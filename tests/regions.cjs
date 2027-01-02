const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { existsSync, readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');
const { serveTaipeiStatus } = require('./health.cjs');

const root = join(__dirname, '..');
const home = 'http://localhost/';
const now = Date.parse('2026-12-01T11:15:00Z');
const iso = offset => new Date(now + offset).toISOString();
const slugs = readdirSync(root).filter(slug => {
  const path = join(root, slug, 'index.html');
  return /^[a-z-]+$/.test(slug) && existsSync(path) && readFileSync(path, 'utf8').includes('data-region=');
});

// Supply raw municipal responses so the browser exercises parsing and coverage checks.
function municipalFeed(slug) {
  const taichung = slug === 'taichung';
  // The importer checks coverage per district, including the largest districts.
  const counts = taichung ? {
    中區: 496, 北區: 1311, 北屯區: 4722, 南區: 2530, 南屯區: 910, 后里區: 1084, 和平區: 83, 外埔區: 1055,
    大安區: 365, 大甲區: 814, 大肚區: 413, 大里區: 3062, 大雅區: 224, 太平區: 3401, 新社區: 502, 東勢區: 461,
    東區: 2466, 梧棲區: 479, 沙鹿區: 2555, 清水區: 1223, 潭子區: 938, 烏日區: 1017, 石岡區: 22, 神岡區: 613,
    西區: 1577, 西屯區: 4118, 豐原區: 353, 霧峰區: 959, 龍井區: 502
  } : {
    七股區: 66, 下營區: 143, 中西區: 986, 仁德區: 778, 佳里區: 313, 六甲區: 156, 北區: 1175, 北門區: 56,
    南化區: 28, 南區: 662, 善化區: 228, 大內區: 57, 學甲區: 87, 安南區: 1608, 安定區: 640, 安平區: 692,
    官田區: 107, 將軍區: 156, 山上區: 40, 左鎮區: 41, 後壁區: 36, 新化區: 357, 新市區: 367, 新營區: 537,
    東區: 1024, 東山區: 160, 柳營區: 515, 楠西區: 44, 歸仁區: 298, 永康區: 1785, 玉井區: 46, 白河區: 126,
    西港區: 270, 關廟區: 179, 鹽水區: 154, 麻豆區: 273
  };
  const districts = Object.keys(counts).sort();
  const areas = districts.flatMap(name => Array(counts[name]).fill(name));
  const address = i => '測試路' + (i + 1) + '號';
  const fixture = { districts, scheduled: [address(0), areas[0]], geocoded: !taichung, requests: 0 };
  if (taichung) {
    const header = ['area', 'village', 'car_licence', 'caption', 'task_type'];
    const windows = [];
    for (const type of ['g', 'r']) {
      for (let day = 1; day <= 7; day++) {
        header.push(type + '_d' + day + '_time_s', type + '_d' + day + '_time_e');
        windows.push(day === 7 ? '' : '08:00', day === 7 ? '' : '08:10');
      }
    }
    const suffix = ',沿街,' + windows.join(',');
    const rows = areas.map((area, i) => area + ',測試里,ABC-123,' + address(i) + suffix);
    return { ...fixture,
      endpoint: 'https://newdatacenter.taichung.gov.tw/api/v1/no-auth/resource.download?rid=3275290e-2375-437e-b7b1-998a4b4907b8',
      contentType: 'text/csv; charset=utf-8', body: header.join(',') + '\r\n' + rows.join('\r\n')
    };
  }
  const data = areas.map((area, i) => ({
    AREA: area, POINTNAME: address(i), ROUTEID: '8', VILLAGE: '測試里', TIME: '08:00',
    LONGITUDE: 120.2, LATITUDE: 23.0, WORKDAY: '一、二、四、五、六', RECYCLEDAY: '二、六'
  }));
  return { ...fixture,
    endpoint: 'https://soa.tainan.gov.tw/Api/Service/Get/84df8cd6-8741-41ed-919c-5105a28ecd6d',
    contentType: 'application/json', body: JSON.stringify({ success: true, data })
  };
}

// Exercise the published bytes, including SHA-256 verification, even during a real outage.
function snapshot(slug) {
  if (slug === 'taichung' || slug === 'tainan') return municipalFeed(slug);
  const raw = readFileSync(join(root, 'data/tw', slug + '.json'));
  const published = JSON.parse(readFileSync(join(root, 'data/tw', slug + '.status.json')));
  const { stops, plates } = JSON.parse(raw);
  const weekly = readFileSync(join(root, slug, 'index.html'), 'utf8').includes('data-weekly');
  const status = {
    ok: true, checked: iso(0), expires: iso((weekly ? 9 : 2) * 86400000),
    version: createHash('sha256').update(raw).digest('hex'), count: stops.length
  };
  if (published.ok) {
    assert.equal(published.version, status.version, slug + ' digest');
    assert.equal(published.count, status.count, slug + ' stop count');
  }
  const districts = [...new Set(stops.map(s => s[1]))].sort();
  const known = s => s.slice(5, 8).some(days => days.includes('1'));
  const scheduled = stops.find(known);
  assert(scheduled, slug + ' has no confirmed collection days');
  // Only assert uncertainty at addresses without a second, scheduled service.
  const addresses = new Set(stops.filter(known).map(s => s[0]));
  const uncertain = stops.find(s => !addresses.has(s[0]));
  const geocoded = stops.some(row => Number.isFinite(row[3]) && Number.isFinite(row[4]));
  return { status, districts, scheduled, uncertain, geocoded, plates };
}

// HTML parsing converts CRLF and lone CR in official addresses to LF, including data-addr.
const htmlAddress = address => address.replace(/\r\n?/g, '\n');

async function selectStop(page, [address, district]) {
  await page.locator('#districtChoices').getByRole('button', { name: district, exact: true }).click();
  await page.waitForSelector('#q:enabled');
  assert.equal(await page.inputValue('#city'), district);
  await page.fill('#q', '無此清運點XYZ');
  assert.equal(await page.locator('.stop-item').count(), 0);
  await page.fill('#q', address.replace(/\s+/g, ' '));
  const items = page.locator('.stop-item');
  const expected = htmlAddress(address);
  const index = await items.evaluateAll((rows, text) => rows.findIndex(row => row.dataset.addr === text), expected);
  assert(index >= 0, district + ' cannot find ' + address);
  const result = items.nth(index);
  assert.equal(await result.getAttribute('data-city'), district);
  await result.click();
  assert.equal(await page.textContent('.sname'), expected);
  assert(decodeURIComponent(page.url()).includes(district + '~'));
}

async function checkRegion(page, slug, { scheduled, uncertain, districts, geocoded, endpoint, plates }) {
  await page.waitForSelector('#districtChoices button');
  const city = await page.getAttribute('main', 'data-name');
  if (slug === 'taichung') {
    assert.match(await page.title(), /^台中垃圾車幾點到？.*清運時間.*回收日.*即時位置/);
    assert.match(await page.getAttribute('meta[name="description"]', 'content'), /^台中市垃圾車.*29 區.*GPS/);
    assert.equal(await page.locator('h1').innerText(), '台中垃圾車幾點到？');
  } else {
    assert((await page.title()).startsWith(city + '垃圾車時間查詢｜'), slug);
  }
  const official = {
    taoyuan: 'route.tyoem.gov.tw',
    'hsinchu-city': '7966.hccg.gov.tw', keelung: 'green-cycle.klcg.gov.tw'
  }[slug];
  if (official) {
    const map = page.locator('.sync-state a#liveBtn');
    assert.equal(new URL(await map.getAttribute('href')).hostname, official);
    assert.equal(await map.getAttribute('target'), '_blank');
    assert.match(await map.getAttribute('rel'), /noreferrer/);
    assert.equal(await page.locator('script[src*="assets/live.js"]').count(), 0);
  } else if (['new-taipei', 'taichung', 'tainan', 'kaohsiung'].includes(slug)) {
    assert(await page.locator('.sync-state button#liveBtn').isVisible());
  }
  assert.equal(await page.title(), await page.getAttribute('meta[property="og:title"]', 'content'));
  assert.equal(await page.locator('#syncNote').evaluate(el => !!el.closest('[data-nosnippet]')), true);
  assert.equal(page.url(), home + slug + '/');
  assert(await page.evaluate(() => window.opener === null));
  assert.equal(await page.getAttribute('main', 'data-region'), slug);
  assert.equal(await page.locator('main[data-direct]').count(), endpoint ? 1 : 0);
  assert.equal(await page.locator('#geoBtn').isVisible(), geocoded, slug + ' locate option');
  assert.equal(await page.locator('#mapToggle').isVisible(), geocoded, slug + ' map option');
  assert.equal(await page.locator('.fav-open').count(), 0, 'favorites leaked into ' + slug);
  assert.deepEqual((await page.locator('#districtChoices button').allTextContents()).sort(), districts);
  if (uncertain) {
    await selectStop(page, uncertain);
    assert(await page.locator('#officialSchedule').isVisible());
    assert.equal(await page.locator('.countdown, #alarmBtn, .cal-opts').count(), 0);
    await page.click('#resetLookup');
  }
  await selectStop(page, scheduled);
  if (slug === 'new-taipei') {
    const button = page.locator('#detail button[data-live-line]');
    assert.equal(await button.getAttribute('data-live-line'), scheduled[11]);
    assert.equal(await button.getAttribute('data-live-area'), scheduled[1]);
    assert.equal(await button.getAttribute('data-live-stop'), htmlAddress(scheduled[0]));
    assert.equal(await button.getAttribute('data-live-at'), scheduled[2]);
    assert.equal(Number(await button.getAttribute('data-live-lon')), scheduled[3]);
    assert.equal(Number(await button.getAttribute('data-live-lat')), scheduled[4]);
    assert.equal(await page.locator('#detail a[href*="dbid="]').count(), 0);
    assert.equal(await page.locator('.live-dialog').count(), 0);
  }
  if (slug === 'kaohsiung') {
    const plate = plates?.[scheduled[11]];
    assert.equal(await page.locator('.plate-link').count(), plate ? 1 : 0);
    if (plate) assert.equal(await page.getAttribute('.plate-link', 'data-live-plate'), plate);
    assert((await page.innerText('.route')).includes(scheduled[8]));
    assert.equal(await page.evaluate(() => {
      const stop = [...selStop];
      stop[8] = 'KEP-7653';
      stop[11] = 'unknown';
      return RegionalSchedule.plateFor(stop);
    }), '', 'a route that looks like a plate must not select a truck');
  } else if (slug !== 'taichung') {
    assert.equal(await page.locator('.plate-link').count(), 0);
  }
  assert.match(await page.textContent('.countdown .big'), /\d/);
  assert(await page.locator('#alarmBtn').isVisible());
  assert(await page.locator('.wtable .wt-on').count() > 0);
  if (endpoint) {
    assert.equal(await page.locator('.wtable .wt-on.g').count(), slug === 'taichung' ? 6 : 5);
    assert.equal(await page.locator('.wtable .wt-on.r').count(), slug === 'taichung' ? 6 : 2);
    assert.match(await page.textContent('.route'), slug === 'taichung' ? /08:00.*08:10/ : /08:00/);
  }
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), slug + ' overflows');
  await page.click('#saveStop');
  const shared = page.url();
  await page.reload();
  await page.waitForSelector('.countdown');
  assert.equal(page.url(), shared);
  assert.equal(await page.textContent('.fav-name'), htmlAddress(scheduled[0]));
  assert.equal(await page.getAttribute('#saveStop', 'aria-pressed'), 'true');
  if (geocoded) {
    await page.click('#mapToggle');
    await page.waitForSelector('.map-picked');
    assert.equal((await page.locator('.map-title').textContent()).trim(), (await page.locator('#cityPicker').textContent()).trim());
    assert(await page.locator('.map-info .truck-art').isVisible());
    assert.doesNotMatch(await page.locator('.map-later').textContent(), /同車/);
    await page.keyboard.press('Escape');
    await page.locator('dialog.stop-map-dialog').waitFor({ state: 'detached' });
  }
}

async function paused(page) {
  await page.waitForSelector('main.paused #retrySync');
  assert.equal(await page.title(), await page.getAttribute('meta[property="og:title"]', 'content'),
    'a failed or expired schedule must restore the stable city title');
  assert.match(await page.textContent('#syncNote'), /暫停/);
  assert(await page.locator('#officialSource').isVisible());
  assert(await page.locator('.workspace').evaluate(el => el.inert));
  assert.equal(await page.locator('.countdown:visible, #alarmBtn:visible, .fav-open:visible, #q:visible').count(), 0);
}

async function taichungNewYear(context, scheduled) {
  const at = local => context.clock.setFixedTime(new Date(local + ':00+08:00'));
  const page = await context.newPage();
  const city = home + 'taichung/';
  await page.addInitScript(() => localStorage.removeItem('regional/taichung/tpe-trash'));
  await at('2026-12-28T23:59');
  await page.goto(city);
  await page.waitForSelector('#q:enabled');
  assert.match(await page.textContent('#syncNote'), /已核對$/);
  const notice = page.locator('#serviceNotice[data-nosnippet]');
  assert.equal(await notice.count(), 0);
  await at('2026-12-29T00:01');
  await notice.waitFor();
  assert.equal(await notice.locator('a').getAttribute('href'), 'https://cleaner.epb.taichung.gov.tw/schedule.aspx');
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await selectStop(page, scheduled);
  assert.equal(await page.getAttribute('.plate-link', 'data-live-plate'), 'ABC-123');
  assert.match(await page.evaluate(() => makeEvent(selStop, TYPES[0], 10)),
    /EXDATE;TZID=Asia\/Taipei:20270101T080000\r\n/);
  await at('2026-12-31T23:59');
  await page.goto(city);
  await selectStop(page, scheduled);
  assert.match(await page.textContent('.today-box'), /後天.*08:00/);
  const exceptions = await page.evaluate(() => makeEvent(selStop, TYPES[0], 10));
  assert.doesNotMatch(exceptions, /EXDATE.*20270101/);
  assert.match(exceptions, /EXDATE;TZID=Asia\/Taipei:20270206T080000/);
  assert.match(exceptions, /EXDATE;TZID=Asia\/Taipei:20270208T080000/);
  await at('2027-01-01T07:55');
  await page.waitForFunction(() => document.getElementById('dayLead').textContent.includes('元旦改定時定點'));
  assert.match(await page.textContent('.today-box'), /明天.*08:00/);
  assert.equal(await page.locator('.wt-head.today').count(), 0);
  await page.click('#timeFilter [data-window="today"]');
  assert.equal(await page.locator('.stop-item').count(), 0);
  assert.equal(await page.evaluate(() => {
    const key = storageKey('tpe-trash-alarm');
    localStorage.setItem(key, JSON.stringify({ city: selectedData.city, stopKey: stopKey(selStop) }));
    checkAlarm();
    const { firedFor } = JSON.parse(localStorage.getItem(key));
    localStorage.removeItem(key);
    return firedFor;
  }), undefined, 'no regular reminder for New Year’s Day');
  assert.deepEqual(await page.evaluate(() => {
    const run = (flags, now) => nextOccur(['', '', '08:00', null, null, flags], 5, 0, new Date(now)).toISOString().slice(0, 10);
    return [run('0000010', '2026-12-25T09:00Z'), run('1111111', '2027-01-03T07:00Z'), run('1111111', '2028-01-01T07:00Z')];
  }), ['2027-01-08', '2027-01-04', '2028-01-01']);
  const district = city + '西屯區/';
  await page.goto(district);
  await page.waitForSelector('#days button');
  assert.equal(await page.locator('#areaResults a').count(), 0);
  assert.match(await page.textContent('#dayLead'), /元旦改定時定點/);
  await at('2027-01-02T00:01');
  await page.waitForSelector('#areaResults a');
  assert.match(await page.textContent('#dayLead'), /週六/);
  await at('2027-01-03T23:59');
  await page.goto(district);
  await page.waitForSelector('#days button');
  assert.match(await page.textContent('#dayLead'), /例假日停收/);
  await notice.waitFor();
  await at('2027-01-04T00:01');
  await notice.waitFor({ state: 'detached' });
  await page.waitForSelector('#areaResults a');
  for (const date of ['2027-02-06', '2027-02-08']) {
    await at(date + 'T07:55');
    await page.goto(district);
    await page.waitForSelector('#days button');
    assert.match(await page.textContent('#dayLead'), /定時定點/);
    assert.equal(await page.locator('#areaResults a').count(), 0);
    await page.goto(city);
    await page.waitForSelector('#q:enabled');
    await selectStop(page, scheduled);
    assert.match(await page.innerText('.detail-holiday'), /定點/);
    assert.match(await page.innerText('.today-box'), /08:00/);
    assert.match(await page.innerText('.today-box'), date.endsWith('06') ? /2\/9/ : /明天/);
  }
  await page.close();
}

async function main() {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try {
    const context = await browser.newContext({
      viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true,
      serviceWorkers: 'block', reducedMotion: 'reduce', timezoneId: 'America/Los_Angeles'
    });
    context.setDefaultTimeout(8000);
    await context.clock.setFixedTime(new Date(now));
    const errors = [];
    context.on('page', page => page.on('pageerror', error => errors.push(page.url() + ' ' + error.message)));
    const fixtures = new Map(slugs.map(slug => [slug, snapshot(slug)]));
    let override = {};
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== new URL(home).origin) return route.abort();
      const path = decodeURIComponent(url.pathname).replace(/\/$/, '/index.html');
      const status = path.match(/^\/data\/tw\/([a-z-]+)\.status\.json$/);
      if (status) return route.fulfill({ json: { ...fixtures.get(status[1]).status, ...override } });
      return route.fulfill({ path: join(root, path) });
    });
    await serveTaipeiStatus(context);
    for (const slug of ['taichung', 'tainan']) {
      const feed = fixtures.get(slug);
      assert(feed, slug + ' is missing from the build');
      await context.route(url => url.href === feed.endpoint, route => {
        const headers = { 'access-control-allow-origin': '*' };
        if (route.request().headers().referer) errors.push(slug + ' sent a referrer to the municipal feed');
        feed.requests++;
        if (override.ok === false) return route.fulfill({ headers, status: 503, body: 'Unavailable' });
        return route.fulfill({ headers, contentType: feed.contentType, body: feed.body });
      });
    }

    const taipei = await context.newPage();
    await taipei.goto(home);
    await taipei.waitForSelector('#q:enabled');
    await taipei.fill('#q', '復興南路');
    await taipei.locator('.stop-item').first().click();
    await taipei.click('#saveStop');
    const original = taipei.url();
    const address = await taipei.textContent('.fav-name');
    const links = await taipei.locator('#cityDialog a').evaluateAll(list => list.map(a => a.pathname.slice(1, -1)));
    assert(slugs.length > 0);
    assert.deepEqual(links.sort(), slugs.sort());
    const trucks = new Set(), scenes = new Set();
    async function checkArtwork(page) {
      const hero = page.locator('.hero-art .truck');
      const mini = page.locator('.skyline .mini-truck .truck');
      const landmark = page.locator('.panorama .landmark');
      const design = await hero.innerHTML();
      assert.equal(await mini.innerHTML(), design);
      trucks.add(design);
      scenes.add(await landmark.innerHTML());
      const bounds = await landmark.boundingBox();
      assert(bounds.width > 50 && bounds.x >= 0 && bounds.x + bounds.width <= page.viewportSize().width);
      assert.equal(await page.locator('#cityDialog section a svg[aria-hidden=true]').count(), slugs.length);
    }
    await checkArtwork(taipei);
    for (const slug of slugs) {
      await taipei.click('#cityPicker');
      const [city] = await Promise.all([
        taipei.waitForEvent('popup'),
        taipei.click('#cityDialog a[href="' + slug + '/"]')
      ]);
      const fixture = fixtures.get(slug);
      await checkRegion(city, slug, fixture);
      await checkArtwork(city);
      if (slug === 'new-taipei') {
        await city.route('**/api/ntpc-gps', route => route.fulfill({ json: { ok: true, checked: iso(0), data: [] } }));
        await city.click('.line-link');
        await city.waitForSelector('#liveBack');
        await city.check('#liveWatch');
      }
      override = { ok: false };
      if (fixture.endpoint) {
        assert.equal(fixture.requests, 2, slug + ' should fetch on each page load');
        await city.reload();
      } else {
        await city.evaluate(() => dispatchEvent(new Event('online')));
      }
      await paused(city);
      assert.equal(await city.locator('.live-dialog[open]').count(), 0, 'an invalid timetable must stop route tracking');
      if (fixture.endpoint) assert(fixture.requests >= 3, slug + ' should attempt a fresh download');
      await city.close();
      override = {};
      assert.equal(taipei.url(), original);
      assert.equal(await taipei.inputValue('#q'), '復興南路');
      assert(await taipei.locator('#cityDialog').isHidden());
    }
    assert.equal(trucks.size, slugs.length + 1, 'each city must have its own truck');
    assert.equal(scenes.size, slugs.length + 1, 'each city must have its own landmark');
    // Each district link opens the exact verified run in the city lookup, even with saved stops.
    const areaPage = await context.newPage();
    for (const [slug, district] of [['new-taipei','板橋區'], ['kaohsiung','鳳山區'],
                                   ['taichung','西屯區'], ['tainan','永康區']]) {
      await areaPage.goto(home + slug + '/');
      await areaPage.click('.schedule-index summary');
      const link = areaPage.locator('.districts a', { hasText: district });
      await link.click();
      await areaPage.waitForSelector('#areaResults a');
      assert.equal(await areaPage.getAttribute('link[rel="canonical"]','href'),
        areaPage.url().replace(home, 'https://tpe-trash-countdown.sectools.tw/'));
      assert((await areaPage.title()).includes(district + '垃圾車時間'));
      assert.equal(await areaPage.locator('#days button').count(), 7);
      assert.equal(await areaPage.locator('#days [aria-pressed=true] span').innerText(), '今天');
      if (slug === 'new-taipei') {
        const roadButton = areaPage.locator('.places button', { hasText: '文化路' });
        await roadButton.click();
        assert.equal(await roadButton.getAttribute('aria-pressed'), 'true');
        await roadButton.click();
        assert.equal(await areaPage.inputValue('#areaQuery'), '');
        await roadButton.click();
        assert.equal(await areaPage.inputValue('#areaQuery'), '文化路');
        await areaPage.locator('#days button[value="3"]').click();
        await areaPage.locator('#days button[value="2"]').click();
        await areaPage.selectOption('#material', '6');
        assert.match(await areaPage.locator('#areaResults a').first().innerText(), /文化路[\s\S]*資源回收/);
        await areaPage.click('#more');
        assert((await areaPage.locator('#areaResults a').count()) > 30);
        await areaPage.fill('#areaQuery', 'NO_MATCH_TEST');
        assert.equal(await areaPage.locator('#areaResults a').count(), 0);
        await areaPage.click('#resetArea');
        assert.equal(await areaPage.inputValue('#areaQuery'), '');
      }
      assert(await areaPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const firstStop = areaPage.locator('#areaResults a').first();
      const name = await firstStop.locator('b').textContent();
      await firstStop.click();
      await areaPage.waitForSelector('.countdown');
      assert.equal(await areaPage.textContent('.sname'), name);
      assert.equal(await areaPage.inputValue('#city'), district);
    }
    override = { ok: false };
    await areaPage.goto(home + 'new-taipei/板橋區/');
    await paused(areaPage);
    assert.equal(await areaPage.locator('#areaResults a').count(), 0);
    override = {};
    await areaPage.click('#retrySync');
    await areaPage.waitForSelector('#areaResults a');
    override = { version: 'f'.repeat(64) };
    await areaPage.evaluate(() => dispatchEvent(new Event('online')));
    await paused(areaPage);
    assert(await areaPage.locator('#areaResults').isHidden());
    override = {};
    await areaPage.close();
    await taipei.reload();
    assert.equal(await taipei.textContent('.fav-name'), address);
    await taipei.waitForSelector('.countdown');
    await taipei.route('**/index.status.json*', route => route.fulfill({ json: { ok: false } }));
    await taipei.evaluate(() => dispatchEvent(new Event('online')));
    await taipei.waitForSelector('#scheduleWarning');
    assert.equal(await taipei.title(), await taipei.getAttribute('meta[property="og:title"]', 'content'));
    assert(await taipei.locator('#scheduleWarning[data-nosnippet]').isVisible());
    assert.equal(await taipei.locator('.countdown, #alarmBtn, .cal-opts').count(), 0);
    assert(await taipei.locator('#officialSchedule').isVisible());

    // A saved stop must not bypass validation on an initial visit or a retry.
    const page = await context.newPage();
    const first = slugs.find(slug => fixtures.get(slug).status);
    const { status } = fixtures.get(first);
    const url = home + first + '/';
    for (override of [
      { ok: false }, { checked: iso(-3600000), expires: iso(-1) },
      { version: '0'.repeat(64) }, { count: 1 + status.count }
    ]) {
      await page.goto(url);
      await paused(page);
    }
    override = {};
    await page.click('#retrySync');
    await page.waitForSelector('.countdown');
    override = { version: 'f'.repeat(64) };
    await page.evaluate(() => dispatchEvent(new Event('online')));
    await paused(page);
    assert.match(await page.textContent('#syncNote'), /新版/);
    override = {};
    await page.click('#retrySync');
    await page.waitForSelector('.countdown');
    await context.clock.setFixedTime(new Date(status.expires));
    await paused(page);

    // Leaving a municipal tab open must not keep an unverified countdown alive.
    await page.goto(home + 'tainan/');
    await page.waitForSelector('.countdown');
    await page.click('#mapToggle');
    await page.waitForSelector('dialog.stop-map-dialog[open]');
    override = { ok: false };
    await context.clock.setFixedTime(new Date(Date.parse(status.expires) + 12 * 3600000));
    await page.evaluate(() => dispatchEvent(new Event('online')));
    await paused(page);
    assert.equal(await page.locator('dialog.stop-map-dialog').count(), 0, 'an expired map must close');
    override = {};
    await taichungNewYear(context, fixtures.get('taichung').scheduled);
    assert.deepEqual(errors, []);
    console.log('PASS: ' + slugs.length + ' city pages, district search, separate favorites, invalid and changed schedules');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

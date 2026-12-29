const assert = require('node:assert/strict');
const { join } = require('node:path');
const { chromium } = require('playwright');
const { serveTaipeiStatus } = require('./health.cjs');

async function testMapList(page) {
  const daily = '1111111';
  const stops = Array.from({ length: 32 }, (_, i) => [
    '附近路' + (i + 1) + '號', '測試里', i === 31 ? '20:40' : '20:50',
    121.521 + i % 8 * 0.00008, 25.032 + Math.floor(i / 8) * 0.00008,
    daily, daily, daily, '測試線',
  ]);
  stops.push(['公園口', '測試里', '20:30', 121.536, 25.032, daily, daily, daily, '公園線']);
  await serveTaipeiStatus(page, {
    index: { updated: '2026/12/17', total: stops.length, cities: [{ name: '大安區', n: stops.length }] },
    '大安區': { stops },
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date('2026-12-17T12:20:00Z'));
  await page.goto('http://localhost/index.html');
  await page.evaluate(() => {
    navigator.geolocation.getCurrentPosition = ok => ok({ coords: { latitude: 25.032, longitude: 121.521, accuracy: 8 } });
  });
  await page.click('#geoBtn');
  await page.locator('.stop-item').nth(19).waitFor();
  await page.click('#mapToggle');
  const entries = page.locator('.map-entry');
  const headline = page.locator('.map-headline');
  const selected = page.locator('.stop-map-summary');
  const stage = page.locator('.stop-map-stage');
  await page.waitForSelector('.map-user');
  assert.equal(await headline.innerText(), '地圖內 32 站', 'the map is not limited to the home page shortlist');
  assert.equal(await entries.count(), 20);
  assert.match(await entries.first().innerText(), /附近路1號[\s\S]*距你 0 m/);
  await page.click('.map-earliest');
  assert.match(await entries.first().innerText(), /20:40[\s\S]*附近路32號/);
  await page.click('.map-expand');
  assert(await stage.isHidden());
  await page.keyboard.press('Escape');
  assert(await stage.isVisible());
  await page.click('.map-expand');
  await page.click('.map-more');
  assert.equal(await entries.count(), 32);
  const row = entries.nth(24);
  await row.focus();
  const scrollTop = () => page.locator('.map-results').evaluate(el => el.scrollTop);
  const top = await scrollTop();
  assert(top > 0);
  const address = await row.locator('strong').innerText();
  await row.press('Enter');
  assert((await selected.innerText()).includes(address));
  assert(await stage.isVisible());
  assert(!page.url().includes('#'), 'previewing from the list should not open details');
  await page.click('.map-list-back');
  assert.equal(await page.locator('.map-expand').getAttribute('aria-expanded'), 'true');
  assert.equal(await scrollTop(), top);
  assert(await row.evaluate(el => el === document.activeElement));
  await page.click('.map-expand');
  await page.click('.map-ranges button:nth-child(2)');
  assert.match(await page.locator('.map-jump').innerText(), /20:30[\s\S]*公園口/);
  await page.click('.map-jump');
  assert.match(await selected.innerText(), /公園口/);
  assert.equal(await page.locator('.map-ranges [aria-pressed=true]').innerText(), '15 分內');
  await page.click('.map-list-back');
  await page.click('.map-reset');
  assert.equal(await headline.innerText(), '地圖內 32 站');

  await page.setViewportSize({ width: 1130, height: 808 });
  await page.click('.map-fit');
  await page.waitForFunction(() => document.querySelector('.map-headline').innerText === '地圖內 33 站');
  const listBox = await page.locator('.map-results').boundingBox();
  assert(listBox.x + listBox.width <= (await stage.boundingBox()).x, 'desktop results should sit beside the map');
  assert.match(await entries.first().innerText(), /公園口/, 'include the new area in time sorting');
  await entries.first().hover();
  assert(await stage.locator('.map-highlight').isVisible());
  await entries.first().focus();
  await page.clock.setFixedTime(new Date('2026-12-17T12:21:00Z'));
  await page.evaluate(() => TrashMap.refresh());
  assert(await entries.first().evaluate(el => el === document.activeElement));
  assert.match(await entries.first().innerText(), /9 分/);
  await page.clock.setFixedTime(new Date('2026-12-27T12:30:00Z'));
  await page.evaluate(() => TrashMap.refresh());
  assert(await page.locator('.map-earliest').isDisabled());
  assert.doesNotMatch(await page.locator('.map-results').innerText(), /\d+ 分\n|停靠中|20:30/);
  assert.match(await entries.first().innerText(), /待確認/);
  await page.click('.map-collapse');
  assert.equal(await page.locator('.stop-item').count(), 20);
}

async function testTimetableMap(page) {
  const daily = '1111111', line = '測試-1 第2車';
  const stops = [
    ['測試路1號', '測試里', '20:24', 121.521, 25.032, daily, daily, daily, line, '20:28'],
    ['測試路2號', '測試里', '20:32', 121.525, 25.032, daily, daily, daily, line, '20:40'],
    ['公園旁', '測試里', '20:31', 121.526, 25.032, daily, daily, daily, '另一線', '20:39'],
    ['公園旁', '測試里', '20:42', 121.526, 25.032, daily, daily, daily, line, '20:52'],
    ['測試路3號', '測試里', '20:56', 121.529, 25.032, daily, daily, daily, line, '21:05'],
  ];
  await serveTaipeiStatus(page, {
    index: { updated: '2026/12/17', total: 5, cities: [{ name: '大安區', n: 5 }] },
    '大安區': { stops },
  });
  const time = '2026-12-17T12:20:00Z';
  await page.clock.setFixedTime(new Date(time));
  await page.goto('http://localhost/index.html');
  await page.fill('#q', '測試路');
  await page.locator('.stop-item').nth(2).waitFor();
  await page.click('#mapToggle');
  const area = page.locator('.stop-map-stage');
  const b = area.getByRole('button', { name: /測試路2號/ });
  const filter = value => page.locator('.map-ranges').getByText(value, { exact: true }).click();
  await filter('15 分內');
  assert.match(await b.innerText(), /12 分/);
  assert.equal(await area.locator('.map-pin').count(), 2);
  await page.click('.map-display');
  assert.match(await b.innerText(), /20:32/);
  const pos = await b.boundingBox();
  await b.click();
  const picked = await b.boundingBox();
  assert.equal(picked.y, pos.y);
  assert.equal(picked.x + picked.width / 2, pos.x + pos.width / 2, 'the check mark does not move the pin');
  await page.click('.map-display');
  const card = page.locator('.stop-map-summary');
  assert.match(await card.innerText(), /測試路2號[\s\S]*12 分/);
  assert.match(await page.locator('.map-later').innerText(), /同車下一站[\s\S]*20:42[\s\S]*公園旁/);
  await page.click('.map-later');
  assert.match(await card.innerText(), /公園旁[\s\S]*20:42/);
  assert.equal(await page.locator('.map-ranges button[aria-pressed=true]').innerText(), '30 分內');
  assert(!page.url().includes('#'));
  await page.click('.map-details');
  assert.match(decodeURIComponent(page.url()), /公園旁\|20:42/);
  await page.click('#backToResults');
  await page.locator('dialog.stop-map-dialog[open]').waitFor();
  await filter('15 分內');
  assert(await card.isHidden());
  await page.click('.map-fit');
  await page.clock.setFixedTime(new Date('2026-12-17T12:25:00Z'));
  await page.evaluate(() => TrashMap.refresh());
  assert.match(await area.getByRole('button', { name: /測試路1號/ }).innerText(), /停靠中/);
  await page.clock.setFixedTime(new Date('2026-12-17T12:30:00Z'));
  await page.evaluate(() => TrashMap.refresh());
  assert.equal(await area.getByRole('button', { name: /測試路1號/ }).count(), 0);
  if (!await b.count()) await area.locator('.map-cluster').first().click();
  await b.click();
  assert.match(await b.innerText(), /2 分/);
  await page.clock.setFixedTime(new Date('2026-12-27T12:30:00Z'));
  await page.evaluate(() => TrashMap.refresh());
  assert(await page.locator('.map-display').isDisabled());
  assert.match(await card.innerText(), /待確認/);
  assert(await page.locator('.map-later').isHidden());
  assert.doesNotMatch(await area.innerText(), /\d+ 分|停靠中/);
  await page.keyboard.press('Escape');
  await page.locator('.stop-map-dialog').waitFor({ state: 'detached' });
  await page.clock.setFixedTime(new Date(time));
  const shared = encodeURIComponent('大安區~測試里~公園旁|20:42|' + line);
  await page.goto('http://localhost/index.html?map=1#' + shared);
  await page.locator('.map-picked').waitFor();
  assert.match(await card.innerText(), /公園旁[\s\S]*20:42/, 'a shared run must not switch to the earlier pickup at the same address');
  await page.click('.map-details');
  assert.match(decodeURIComponent(page.url()), /公園旁\|20:42/);
}

async function testSameAddress(page) {
  // Official IDs 2011 and 2013 share an address and route yet are 1.06 km apart.
  const address = '臺北市內湖區金湖路363巷103號';
  const stops = [
    [address, '明湖里', '21:32', 121.60993, 25.07148, '0110111', '0110111', '0110111', '東湖-2 第3車', '21:40'],
    [address, '金湖里', '21:43', 121.59949, 25.07298, '0110111', '0110111', '0110111', '東湖-2 第3車', '21:48'],
  ];
  await serveTaipeiStatus(page, {
    index: { updated: '2026/12/3', total: 2, cities: [{ name: '內湖區', n: 2 }] },
    '內湖區': { stops },
  });
  await page.goto('http://localhost/index.html');
  await page.fill('#q', '金湖路363巷103號');
  await page.locator('.stop-item').nth(1).waitFor();
  assert.equal(await page.locator('.stop-item').count(), 2);
  await page.click('#mapToggle');
  await page.locator('.map-pin').nth(1).waitFor();
  await page.locator('.stop-map-stage').getByRole('button', { name: /金湖路363巷103號.*金湖里.*21:43/ }).click();
  assert.equal(new URL(page.url()).hash, '', 'preview does not change the URL');
  assert.match(await page.locator('.stop-map-summary').innerText(), /金湖里[\s\S]*21:43/);
  await page.click('.map-details');
  assert.match(decodeURIComponent(page.url()), /金湖里~.*21:43/);
  assert.equal(await page.locator('.slot').count(), 0);
  assert.equal(await page.locator('.stop-item.sel').count(), 1);
  assert.match(await page.locator('.stop-item.sel').innerText(), /金湖里/);
  assert.match(await page.locator('.stop-map-summary').innerText(), /金湖里[\s\S]*21:43/);
  await page.click('#backToResults');
  await page.locator('.map-picked').waitFor();
  await page.evaluate(() => {
    navigator.geolocation.getCurrentPosition = ok => ok({ coords: { latitude: 25.07298, longitude: 121.59949 } });
  });
  await page.click('.map-locate');
  await page.waitForFunction(() => document.getElementById('village').value === '金湖里');
  assert.match(await page.locator('.stop-item').first().innerText(), /金湖里[\s\S]*21:43/);
  assert.equal(await page.locator('.stop-item').count(), 2, 'nearest lookup retains both sites');
  await page.locator('.map-user').waitFor();
  await page.click('.map-collapse');
  await page.locator('#stopMap').waitFor({state: 'hidden'});
  await page.selectOption('#village', '明湖里');
  assert.equal(await page.locator('.stop-item').count(), 1);
  assert.match(await page.locator('.stop-item').innerText(), /明湖里[\s\S]*21:32/);

  const sizes = await page.evaluate(() => groupLocations([
    ['同址', '甲里', '19:00', 121.55, 25.05],
    ['同址', '甲里', '17:00', 121.55003, 25.05],
    ['同址', '乙里', '17:00', 121.55, 25.05],
    ['同址', '甲里', '21:00', 121.552, 25.05],
  ]).groups.map(group => group.map(s => s[2])));
  assert.deepEqual(sizes, [['17:00', '19:00'], ['17:00'], ['21:00']]);
}

async function main() {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 690 }, serviceWorkers: 'block' });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    let offline = false;
    // Don't request real map tiles in the test suite, even on a networked machine.
    await page.route('https://vector.openstreetmap.org/**', route => route.abort());
    await page.route('https://tile.openstreetmap.org/**', route => offline ? route.abort() : route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>',
    }));
    await page.route('http://localhost/**', route => {
      const path = decodeURIComponent(new URL(route.request().url()).pathname);
      if (path !== '/') return route.fulfill({ path: join(__dirname, '..', path) });
      return route.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8">
        <style>*{box-sizing:border-box}body{width:242px;margin:auto;font:13px sans-serif}button{font:inherit}</style>
        <link rel="stylesheet" href="/assets/vendor/leaflet/leaflet.css">
        <link rel="stylesheet" href="/assets/map.css">
        <script src="/assets/vendor/leaflet/leaflet.js"></script>
        <script src="/assets/streets.js"></script>
        <script src="/assets/map.js"></script><div id="stopMap"></div>` });
    });
    await page.goto('http://localhost/');
    await page.evaluate(() => {
      window.rows = Array.from({ length: 4000 }, (_, i) => ({
        group: [['測試路' + i + '號', '測試里', '19:15', 121.5 + i % 50 / 500, 25 + Math.floor(i / 50) / 500]],
      }));
      window.schedule = '今天 19:15';
      window.show = (rows, lang = 'zh', selectedStop, regionName) => TrashMap.show({
        container: document.getElementById('stopMap'), rows, lang, selectedStop, regionName,
        onSelect: row => { window.picked = row; },
        onNearby: coords => { window.area = coords; },
        onClose: () => TrashMap.hide(),
        valid: () => true, now: () => new Date(),
        getRun: row => ({ at: new Date(), label: window.schedule, clock: '19:15', stop: row.group[0] }),
      });
      show(rows);
    });
    const markers = page.locator('.map-marker button');
    const summary = page.locator('.stop-map-summary');
    const pin = page.locator('.map-pin');
    const fits = () => page.locator('.stop-map-dialog').evaluate(el => el.scrollWidth <= el.clientWidth);
    assert(await summary.isHidden());
    assert.match(await page.locator('.stop-map-help').innerText(), /表定清運點，未提供車輛即時位置/);
    assert(await markers.count() < 50, 'all-city results are clustered before rendering');
    assert.equal(await markers.evaluateAll(nodes => nodes.reduce((sum, b) =>
      sum + (b.matches('.map-cluster') ? +b.querySelector('b').textContent : 1), 0)), 4000);
    assert(await page.getByRole('link', { name: 'OpenStreetMap' }).isVisible());
    await page.locator('.map-cluster').first().press('Enter');
    assert(await page.locator('.stop-map-stage').evaluate(el => el === document.activeElement));
    await page.evaluate(() => show(rows.slice(0, 1), 'zh', null, '新北市'));
    assert.match(await page.locator('.stop-map-help strong').innerText(), /表定清運點.*選站.*完整班表.*查車/);
    assert.match(await page.locator('.stop-map-privacy').innerText(), /OpenStreetMap 會收到地圖瀏覽範圍/);
    await pin.click();
    assert(await page.evaluate(() => !window.picked));
    await page.getByRole('button', { name: '完整班表', exact: true }).click();
    assert(await page.evaluate(() => window.picked === rows[0]));
    assert.equal(await pin.getAttribute('aria-current'), 'location');
    assert.match(await summary.getAttribute('aria-label'), /已選[\s\S]*測試路0號[\s\S]*下一班[\s\S]*今天 19:15/);
    await pin.focus();
    await page.evaluate(() => { window.schedule = '明天 19:15–19:20'; TrashMap.refresh(); });
    assert(await pin.evaluate(el => el === document.activeElement));
    assert.match(await summary.innerText(), /明天 19:15–19:20/);
    assert.match(await pin.getAttribute('aria-label'), /明天 19:15–19:20/);
    assert(await fits());
    await page.getByRole('button', { name: '搜尋這一帶' }).click();
    const [lat, lon] = await page.evaluate(() => window.area);
    assert(Math.abs(lat - 25) < 0.0001 && Math.abs(lon - 121.5) < 0.0001);
    await page.evaluate(() => {
      rows[1].group[0][3] = rows[0].group[0][3];
      show(rows.slice(0, 2));
    });
    const cluster = page.locator('.map-cluster');
    await cluster.press('Enter');
    const choice = page.locator('.map-choice').nth(1);
    assert.match(await choice.innerText(), /測試路1號[\s\S]*明天 19:15/);
    await choice.press('Escape');
    assert(await cluster.evaluate(el => el === document.activeElement));
    assert(await choice.isHidden());
    await cluster.click();
    await choice.press('Enter');
    await summary.click();
    assert(await page.evaluate(() => window.picked === rows[1]));
    assert.equal(await cluster.getAttribute('aria-current'), 'location');
    assert.match(await summary.innerText(), /測試路1號/);
    await page.evaluate(() => { TrashMap.select(rows[0].group[0]); window.picked = null; });
    await summary.press('Enter');
    assert(await page.evaluate(() => window.picked === rows[0]), 'summary reopens the selected row');
    await page.evaluate(() => TrashMap.select(null));
    assert(await summary.isHidden());
    assert.equal(await page.locator('.map-picked').count(), 0);
    for (const [lang, next, note] of [
      ['en', 'Next pickup', 'Live truck locations'],
      ['vi', 'Lượt tiếp theo', 'không có vị trí xe'],
      ['id', 'Jadwal berikutnya', 'Lokasi truk'],
    ]) {
      await page.evaluate(lang => {
        rows[2].group[0][0] = '臺北市大安區復興南路2段10號前人行道';
        show(rows.slice(2, 3), lang, rows[2].group[0]);
      }, lang);
      assert((await summary.getAttribute('aria-label')).includes(next));
      assert((await page.locator('.stop-map-help').innerText()).includes(note));
      assert(await fits(), lang);
      await summary.click();
      assert(await page.evaluate(() => window.picked === rows[2]), 'preselected stop opens its countdown');
    }
    offline = true;
    await page.evaluate(() => show(rows.slice(-10), 'en'));
    await page.getByText(/Street map unavailable/).waitFor();
    offline = false;
    await page.getByRole('button', { name: 'Retry map' }).click();
    await page.locator('.leaflet-tile-loaded').first().waitFor();
    assert(await page.locator('.map-notice').isHidden());
    await page.evaluate(() => show([]));
    assert.match(await page.locator('#stopMap').innerText(), /請改用清單/);
    await page.evaluate(() => TrashMap.hide());
    assert.equal(await page.locator('#stopMap > *').count(), 0);
    await testSameAddress(page);
    await testTimetableMap(page);
    await testMapList(page);
    assert.deepEqual(errors, []);
    console.log('PASS: map, clusters, viewport lists, sorting, focus, stop selection, area lookup, expiry and tile recovery');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const { serveTaipeiStatus } = require('./health.cjs');

(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  try {
    const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 320, height: 570 }, colorScheme: 'dark' });
    const errors = [];
    const requests = [];
    page.on('pageerror', error => errors.push(error.message));

    await page.route('http://localhost/**', route => {
      const pathname = decodeURIComponent(new URL(route.request().url()).pathname);
      const file = pathname.endsWith('/') ? pathname + 'index.html' : pathname;
      return route.fulfill({ path: path.join(__dirname, '..', file) });
    });
    await serveTaipeiStatus(page);
    let failXinzhuang = true;
    const index = { cities: [{ name: '板橋區', n: 30 }, { name: '新莊區', n: 1 }] };
    const stop = (address, village, time, route) => [address, village, time, 0, 0, '', '', '', route];
    const officialMap = 'https://crd-rubbish.epd.ntpc.gov.tw/dispPageBox/Ntpcepd/NtpMP.aspx?ddsPageID=MAP';
    const mapRequests = [];
    await page.context().route(officialMap, route => {
      mapRequests.push(route.request().headers());
      return route.fulfill({ contentType: 'text/html', body: '<title>Official map fixture</title>' });
    });
    await page.route('https://ntpc-trash-countdown.sectools.tw/data/**', async route => {
      const file = decodeURIComponent(new URL(route.request().url()).pathname).split('/').pop();
      requests.push(file);
      const headers = { 'access-control-allow-origin': '*' };
      if (file === 'index.json') return route.fulfill({ json: index, headers });
      if (file === '板橋區.json') return route.fulfill({ json: { stops: [
        stop('文化路一段7號', '江翠里', '19:05', 'A1路線'), stop('中山路194號', '九如里', '19:50', 'A11路線'),
        ...Array.from({ length: 28 }, (_, i) => stop(`民生路${i + 1}號`, '九如里', '19:55', 'A12路線')),
      ] }, headers });
      if (failXinzhuang) return route.fulfill({ status: 503, headers });
      return route.fulfill({ json: { stops: [stop('中正路250號', '中華里', '20:10', '新莊1路線')] }, headers });
    });

    await page.goto('http://localhost/');
    await page.fill('#q', '新北市板橋區文化路１段');
    assert.deepEqual(requests, [], 'should not fetch sister-site data until opened');
    await page.click('#ntpcBtn');
    const modal = page.getByRole('dialog', { name: '查新北市清運點' });
    const result = modal.locator('#ntpcResults a');
    await result.first().waitFor();
    assert.equal(await modal.locator('#ntpcDistrict').inputValue(), '板橋區');
    assert.equal(await modal.locator('#ntpcQuery').inputValue(), '新北市板橋區文化路１段');
    assert.deepEqual(requests, ['index.json', '板橋區.json']);
    assert.equal(await result.count(), 1);
    assert.match(await result.innerText(), /19:05/);
    const url = new URL(await result.getAttribute('href'));
    assert.equal(url.origin, 'https://ntpc-trash-countdown.sectools.tw');
    assert.equal(decodeURIComponent(url.hash.slice(1)), '板橋區~江翠里~文化路一段7號|19:05|A1路線');
    assert(await modal.evaluate(el => el.scrollWidth <= innerWidth));
    assert.equal(await modal.evaluate(el => getComputedStyle(el).colorScheme), 'dark');

    const liveLink = modal.getByRole('link', { name: '新北垃圾車即時位置', exact: true });
    assert.equal(await liveLink.getAttribute('href'), officialMap);
    await modal.getByRole('button', { name: '關閉' }).focus();
    await page.keyboard.press('Tab');
    assert(await liveLink.evaluate(el => el === document.activeElement));
    const popup = await Promise.all([page.waitForEvent('popup'), page.keyboard.press('Enter')]).then(([opened]) => opened);
    await popup.waitForLoadState();
    assert.equal(popup.url(), officialMap);
    assert.equal(mapRequests.length, 1);
    assert.equal(mapRequests[0].referer, undefined);
    await popup.close();
    assert(await modal.isVisible());
    assert.equal(await modal.locator('#ntpcDistrict').inputValue(), '板橋區');
    assert.equal(await result.getAttribute('href'), url.href);

    const queryTop = () => modal.locator('#ntpcQuery').evaluate(el => el.getBoundingClientRect().top);
    const filterTop = await queryTop();
    const backgroundScroll = await page.evaluate(() => window.scrollY);
    await modal.locator('#ntpcQuery').fill('新北市板橋區江翠里文化路１段七號');
    assert.equal(await result.getAttribute('href'), url.href);
    await modal.locator('#ntpcQuery').fill('九如里 中山路 九四號');
    assert.equal(await result.count(), 0, '94號 must not match 194號');
    await modal.locator('#ntpcQuery').fill('九如里 中山路');
    assert.match(await result.innerText(), /19:50/);
    await modal.locator('#ntpcQuery').fill('沒有這條路');
    assert.match(await modal.locator('#ntpcStatus').innerText(), /找不到/);
    await modal.locator('#ntpcQuery').fill('');
    assert.equal(await result.count(), 24);
    assert.equal(await queryTop(), filterTop);
    assert.equal(await page.evaluate(() => window.scrollY), backgroundScroll);
    assert(await modal.locator('#ntpcLive').isVisible());
    await modal.locator('#ntpcDistrict').selectOption('新莊區');
    await modal.getByRole('button', { name: '重新載入' }).waitFor();
    assert.match(await modal.locator('#ntpcStatus').innerText(), /無法載入/);
    assert.match(await modal.locator('#ntpcSource').getAttribute('href'), /^https:\/\/ntpc-trash-countdown\.sectools\.tw\//);
    failXinzhuang = false;
    await modal.getByRole('button', { name: '重新載入' }).click();
    await result.waitFor();
    assert.match(await result.innerText(), /20:10/);
    assert.equal(await queryTop(), filterTop);
    assert.equal(await page.evaluate(() => window.scrollY), backgroundScroll);

    await page.keyboard.press('Escape');
    await modal.waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => document.activeElement.id), 'ntpcBtn');
    await page.reload();
    await page.context().setOffline(true);
    await page.click('#ntpcBtn');
    assert.match(await modal.locator('#ntpcStatus').innerText(), /目前離線/);
    assert(await modal.locator('#ntpcSource').isVisible());
    assert(await liveLink.isVisible());
    await page.context().setOffline(false);

    for (const [lang, label] of [
      ['en', 'Live New Taipei garbage truck map'],
      ['vi', 'Vị trí xe thu gom Tân Bắc theo thời gian thực'],
      ['id', 'Lokasi terkini truk sampah New Taipei'],
    ]) {
      await page.goto(`http://localhost/${lang}/`);
      await page.click('#ntpcBtn');
      assert(await page.getByRole('link', { name: label, exact: true }).isVisible());
    }
    assert.deepEqual(errors, []);
    console.log('PASS New Taipei pickup dialog search, official map, keyboard focus, layout, recovery and translations');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

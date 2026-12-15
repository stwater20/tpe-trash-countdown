const assert = require('node:assert/strict');
const { join } = require('node:path');
const { chromium } = require('playwright');

async function testSameAddress(page) {
  // Official IDs 2011 and 2013 share an address and route yet are 1.06 km apart.
  const address = '臺北市內湖區金湖路363巷103號';
  const stops = [
    [address, '明湖里', '21:32', 121.60993, 25.07148, '0110111', '0110111', '0110111', '東湖-2 第3車', '21:40'],
    [address, '金湖里', '21:43', 121.59949, 25.07298, '0110111', '0110111', '0110111', '東湖-2 第3車', '21:48'],
  ];
  await page.route('http://localhost/data/index.json', r => r.fulfill({ json: {
    updated: '2026/12/3', total: 2, cities: [{ name: '內湖區', n: 2 }],
  } }));
  await page.route('http://localhost/data/' + encodeURIComponent('內湖區') + '.json', r => r.fulfill({ json: { stops } }));
  await page.goto('http://localhost/index.html');
  await page.fill('#q', '金湖路363巷103號');
  await page.locator('.stop-item').nth(1).waitFor();
  assert.equal(await page.locator('.stop-item').count(), 2);
  await page.click('#mapToggle');
  await page.locator('.map-pin').nth(1).waitFor();
  await page.locator('.stop-map-stage').getByRole('button', { name: /金湖路363巷103號.*金湖里.*21:43/ }).click();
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
  await page.click('#geoBtn');
  await page.waitForFunction(() => document.getElementById('village').value === '金湖里');
  assert.match(await page.locator('.stop-item').first().innerText(), /金湖里[\s\S]*21:43/);
  assert.equal(await page.locator('.stop-item').count(), 2, 'nearest lookup retains both sites');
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
    const page = await browser.newPage({ viewport: { width: 320, height: 690 } });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    let offline = false;
    // Don't request real map tiles in the test suite, even on a networked machine.
    await page.route('https://tile.openstreetmap.org/**', route => offline ? route.abort() : route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>',
    }));
    await page.route('http://localhost/**', route => {
      const path = new URL(route.request().url()).pathname;
      if (path !== '/') return route.fulfill({ path: join(__dirname, '..', path) });
      return route.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8">
        <style>*{box-sizing:border-box}body{width:242px;margin:auto;font:13px sans-serif}button{font:inherit}</style>
        <link rel="stylesheet" href="/assets/vendor/leaflet/leaflet.css">
        <link rel="stylesheet" href="/assets/map.css">
        <script src="/assets/vendor/leaflet/leaflet.js"></script>
        <script src="/assets/map.js"></script><div id="stopMap"></div>` });
    });
    await page.goto('http://localhost/');
    await page.evaluate(() => {
      window.rows = Array.from({ length: 4000 }, (_, i) => ({
        group: [['測試路' + i + '號', '測試里', '19:15', 121.5 + i % 50 / 500, 25 + Math.floor(i / 50) / 500]],
      }));
      window.schedule = '今天 19:15';
      window.show = (rows, lang = 'zh', selectedStop) => TrashMap.show({
        container: document.getElementById('stopMap'), rows, lang, selectedStop,
        onSelect: row => { window.picked = row; },
        onNearby: coords => { window.area = coords; },
        onClose: () => TrashMap.hide(),
        getNext: () => window.schedule,
      });
      show(rows);
    });
    const markers = page.locator('.map-marker button');
    const summary = page.locator('.stop-map-summary');
    const pin = page.locator('.map-pin');
    const fits = () => page.locator('#stopMap').evaluate(el => el.scrollWidth <= el.clientWidth);
    assert(await summary.isHidden());
    assert.match(await page.locator('.stop-map-help').innerText(), /表定清運點，未提供車輛即時位置/);
    assert(await markers.count() < 50, 'all-city results are clustered before rendering');
    assert.equal(await markers.evaluateAll(nodes => nodes.reduce((sum, b) => sum + (+b.textContent || 1), 0)), 4000);
    assert(await page.getByRole('link', { name: 'OpenStreetMap' }).isVisible());
    await page.locator('.map-cluster').first().press('Enter');
    assert(await page.locator('.stop-map-stage').evaluate(el => el === document.activeElement));
    await page.evaluate(() => show(rows.slice(0, 1)));
    await page.getByRole('button', { name: /測試路0號.*今天 19:15/ }).click();
    assert(await page.evaluate(() => window.picked === rows[0]));
    assert.equal(await pin.getAttribute('aria-current'), 'location');
    assert.match(await summary.innerText(), /已選[\s\S]*測試路0號[\s\S]*下一班[\s\S]*今天 19:15/);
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
      assert((await summary.innerText()).includes(next));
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
    assert.deepEqual(errors, []);
    console.log('PASS: mobile map, clusters, keyboard, stop selection, area lookup and tile recovery');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

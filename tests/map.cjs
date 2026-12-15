const assert = require('node:assert/strict');
const { join } = require('node:path');
const { chromium } = require('playwright');

async function main() {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 690 } });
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
        <style>*{box-sizing:border-box}body{width:242px;margin:auto}</style>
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
      window.show = (rows, lang = 'zh') => TrashMap.show({
        container: document.getElementById('stopMap'), rows, lang,
        onSelect: row => { window.picked = row.group[0][0]; },
        onNearby: coords => { window.area = coords; },
        getNext: () => '今天 19:15',
      });
      show(rows);
    });
    const markers = page.locator('.map-marker button');
    assert(await markers.count() < 50, 'all-city results are clustered before rendering');
    assert.equal(await markers.evaluateAll(nodes => nodes.reduce((sum, b) => sum + (+b.textContent || 1), 0)), 4000);
    assert(await page.getByRole('link', { name: 'OpenStreetMap' }).isVisible());
    await page.locator('.map-cluster').first().press('Enter');
    assert(await page.locator('.stop-map-stage').evaluate(el => el === document.activeElement));
    await page.evaluate(() => show(rows.slice(0, 1)));
    await page.getByRole('button', { name: /測試路0號.*今天 19:15/ }).click();
    assert.equal(await page.evaluate(() => window.picked), '測試路0號');
    await page.getByRole('button', { name: '搜尋這一帶' }).click();
    const [lat, lon] = await page.evaluate(() => window.area);
    assert(Math.abs(lat - 25) < 0.0001 && Math.abs(lon - 121.5) < 0.0001);
    await page.evaluate(() => {
      rows[1].group[0][3] = rows[0].group[0][3];
      show(rows.slice(0, 2));
    });
    await page.locator('.map-cluster').click();
    await page.locator('.map-cluster').click();
    await page.getByRole('button', { name: '測試路1號' }).press('Enter');
    assert.equal(await page.evaluate(() => window.picked), '測試路1號');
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
    assert.deepEqual(errors, []);
    console.log('PASS: mobile map, clusters, keyboard, stop selection, area lookup and tile recovery');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

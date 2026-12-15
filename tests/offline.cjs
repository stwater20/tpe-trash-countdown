const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { join } = require('node:path');
const { chromium } = require('playwright');
const { taipeiStatus } = require('./health.cjs');

async function main() {
  const worker = await readFile(join(__dirname, '..', 'sw.js'));
  const stamp = taipeiStatus();
  const server = createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (pathname === '/preview/data/index.status.json') {
      response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        .end(JSON.stringify(stamp(Date.now())));
      return;
    }
    if (/^\/preview\/(?:index\.html|assets\/[\w.-]+\.(js|css)|data\/(?:index|[^/]+區)\.json)$/.test(pathname)) {
      const type = { html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json' };
      readFile(join(__dirname, '..', pathname.slice('/preview/'.length))).then(bytes => {
        response.writeHead(200, { 'Content-Type': type[pathname.split('.').pop()] + '; charset=utf-8' }).end(bytes);
      }).catch(() => response.writeHead(404).end());
      return;
    }
    if (pathname === '/preview/sw.js') {
      response.writeHead(200, { 'Content-Type': 'text/javascript' }).end(worker);
      return;
    }
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      .end(`<title>${pathname}</title><h1>${pathname}</h1>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

  let browser;
  try {
    browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
    const context = await browser.newContext();
    const page = await context.newPage();
    const home = `http://127.0.0.1:${server.address().port}/preview/`;
    await page.goto(home);
    await page.evaluate(async () => {
      await caches.open('another-app');
      await caches.open('tpe-trash-v0');
      await navigator.serviceWorker.register('sw.js');
    });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    const cacheNames = await page.evaluate(() => caches.keys());
    assert(cacheNames.includes('another-app'), 'activation preserves sibling web apps’ caches');
    assert(!cacheNames.includes('tpe-trash-v0'), 'activation removes only superseded site caches');

    await page.evaluate(() => fetch('cdn-cgi/rum/test').then(r => r.text()));
    // Cache a real Taipei schedule. Its freshness proof must require a network connection.
    await page.goto(home + 'index.html');
    await page.selectOption('#city', '大安區');
    await page.fill('#q', '復興南路2段10號');
    await page.locator('.stop-item').first().click();
    await page.locator('.countdown').waitFor();
    const schedule = await page.locator('#detail .route').innerText();
    assert.match(schedule, /\d{2}:\d{2}/);
    await page.goto(home + 'visited/?map=1');
    await page.waitForFunction(async () => {
      const cacheNames = (await caches.keys()).filter(name => /^tpe-trash-v\d+$/.test(name));
      return !!await (await caches.open(cacheNames[0])).match(location.pathname);
    });
    const cached = await page.evaluate(async () => {
      const cache = await caches.open((await caches.keys()).find(name => /^tpe-trash-v\d+$/.test(name)));
      return (await cache.keys()).map(request => request.url);
    });
    assert(!cached.some(url => url.includes('cdn-cgi/') || url.includes('map=1') || url.includes('.status.json')));

    await context.setOffline(true);
    await page.goto(home + 'index.html');
    await page.locator('#scheduleWarning').waitFor();
    await page.selectOption('#city', '大安區');
    await page.fill('#q', '復興南路2段10號');
    await page.locator('.stop-item').first().click();
    assert.match(await page.locator('.sname').innerText(), /復興南路2段10號/);
    assert.equal(await page.locator('#detail .route').innerText(), schedule);
    assert.equal(await page.locator('#officialSchedule').getAttribute('href'), 'https://www.dep-trash-can.gov.taipei/tcr/');
    assert.equal(await page.locator('.countdown:visible, #alarmBtn:visible, .btn.cal:visible, #gcal:visible').count(), 0);
    await page.goto(home + 'privacy/');
    assert.equal(await page.locator('h1').innerText(), '/preview/privacy/');
    await page.goto(home + 'visited/?source=offline-test');
    assert.equal(await page.locator('h1').innerText(), '/preview/visited/');
    const uncached = await page.goto(home + 'uncached/');
    assert.equal(uncached.status(), 503);
    assert.equal(await page.locator('h1').innerText(), '目前離線');
    await page.getByRole('link', { name: '回台北倒垃圾首頁' }).click();
    assert.equal(page.url(), home);
    assert.equal(await page.locator('h1').innerText(), '/preview/');
    console.log('PASS: cache isolation, cached deep links and offline recovery under a subpath');
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

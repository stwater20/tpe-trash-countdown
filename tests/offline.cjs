const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { join } = require('node:path');
const { chromium } = require('playwright');

async function main() {
  const worker = await readFile(join(__dirname, '..', 'sw.js'));
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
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
    await page.goto(home + 'visited/?map=1');
    await page.waitForFunction(async () => {
      const cacheNames = (await caches.keys()).filter(name => /^tpe-trash-v\d+$/.test(name));
      return !!await (await caches.open(cacheNames[0])).match(location.pathname);
    });
    const cached = await page.evaluate(async () => {
      const cache = await caches.open((await caches.keys()).find(name => /^tpe-trash-v\d+$/.test(name)));
      return (await cache.keys()).map(request => request.url);
    });
    assert(!cached.some(url => url.includes('cdn-cgi/') || url.includes('map=1')));

    await context.setOffline(true);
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

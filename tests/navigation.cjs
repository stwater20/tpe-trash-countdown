const { chromium } = require('playwright');
const { serveTaipeiStatus } = require('./health.cjs');
const assert = require('node:assert/strict');
const { join } = require('node:path');

async function checkSharing(page, expected) {
  const before = page.url();
  const actions = await page.evaluate(async () => {
    const calls = [];
    let outcome = 'success';
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: { writeText: async url => calls.push(['copy', outcome, url]) }
    });
    navigator.share = async ({ url }) => {
      if (outcome !== 'success') throw new DOMException('Share failed', outcome);
      calls.push(['share', url]);
    };
    for (outcome of ['success', 'AbortError', 'NotAllowedError']) await shareLink();
    outcome = 'unavailable';
    navigator.share = undefined;
    await shareLink();
    return calls;
  });
  assert.deepEqual(actions, [
    ['share', expected], ['copy', 'NotAllowedError', expected], ['copy', 'unavailable', expected]
  ]);
  assert.equal(page.url(), before, 'sharing must not navigate away from the current view');
}

async function testNavigation(browser, width, height) {
  const mobile = width <= 760;
  const page = await browser.newPage({
    viewport: { width, height }, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block',
    reducedMotion: mobile ? 'reduce' : 'no-preference', timezoneId: 'America/Los_Angeles'
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('http://localhost/**', route => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname).replace(/\/$/, '/index.html');
    return route.fulfill({ path: join(__dirname, '..', path) });
  });
  await serveTaipeiStatus(page);
  await page.route('https://**', route => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'
  }));
  const focus = selector => page.waitForFunction(s => document.activeElement.matches(s), selector);
  const settle = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  const top = async selector => (await page.locator(selector).boundingBox()).y;
  async function visible(selector) {
    await settle();
    const rect = await page.locator(selector).boundingBox();
    assert(rect && rect.y >= -1 && rect.y + rect.height <= height + 1,
      width + ' × ' + height + ' ' + selector + ' ' + JSON.stringify(rect));
  }
  const atDetail = async () => {
    await focus('#detail');
    await visible('#backToResults');
    await visible('.countdown');
  };
  const home = 'http://localhost/';
  await page.clock.setFixedTime(new Date('2026-12-01T11:15:00Z'));
  await page.goto(home);
  await page.waitForSelector('#q:enabled');
  await visible('#q');
  await visible('#geoBtn');
  await page.fill('#q', '復興南路');
  await page.press('#q', 'Enter');
  await focus('.stop-item');
  await visible('.stop-item:first-child');
  const result = page.locator('.stop-item').nth(16);
  const address = await result.getAttribute('data-addr');
  await result.click();
  await atDetail();
  const shared = page.url();
  assert(decodeURIComponent(shared).includes(address));
  // Save without shifting the tapped control. Keep the same nested scroll offset.
  const position = await top('#saveStop');
  await page.click('#saveStop');
  await settle();
  assert(Math.abs(await top('#saveStop') - position) < 2, 'saving a stop must preserve its viewport position');
  await page.goBack();
  await focus('.stop-item.sel');
  await visible('.stop-item.sel');
  assert.equal(await page.locator('.stop-item.sel').getAttribute('data-addr'), address);
  assert.equal(await page.inputValue('#q'), '復興南路');
  assert.equal(await page.inputValue('#city'), '');
  await page.goForward();
  await atDetail();
  await page.click('#backToResults');
  await focus('.stop-item.sel');
  await visible('.stop-item.sel');
  assert.equal(page.url(), home);
  await checkSharing(page, shared);
  await page.click('#resetLookup');
  await focus('#q');
  assert.equal(await page.inputValue('#q'), '');
  assert(!page.url().includes('#'));
  await page.fill('#q', '中山北路1段35號');
  await page.press('#q', 'Enter');
  await atDetail();
  await page.locator('.cal-opts summary').click();
  const other = page.locator('.slot:not(.sel)').first();
  await other.scrollIntoViewIfNeeded();
  const offset = await top('.slots');
  await other.click();
  await focus('.slot.sel');
  assert(Math.abs(await top('.slots') - offset) < 2);
  assert(await page.locator('.cal-opts').evaluate(el => el.open));
  await page.keyboard.press('Escape');
  await focus('.stop-item.sel');
  await page.click('.fav-open');
  await atDetail();
  await page.click('#backToResults');
  await focus('.fav-open');
  await visible('.fav-open');
  await page.goto(home);
  await page.waitForSelector('.result');
  await settle();
  assert.equal(await page.evaluate(() => window.scrollY), 0, 'restoring a saved stop should not jump past search');
  await page.click('#mapToggle');
  await focus('.stop-map-stage');
  assert.equal(new URL(page.url()).searchParams.get('map'), '1');
  await page.goBack();
  await focus('#resultsTop');
  await visible('#status');
  assert(await page.locator('#stopMap').isHidden());
  await page.goForward();
  await focus('.stop-map-stage');
  await visible('.stop-map-actions');
  await page.click('.map-collapse');
  await page.waitForURL(url => !url.searchParams.has('map'));
  await visible('#status');
  await page.goto(shared.replace('/#', '/?map=1#'));
  await page.waitForSelector('.map-picked');
  await visible('.stop-map-actions');
  await visible('.map-picked');
  const pin = await page.locator('.map-picked').first().boundingBox();
  await page.click('.stop-map-summary');
  await atDetail();
  await page.goBack();
  await focus('.map-picked');
  await visible('.stop-map-actions');
  const restored = await page.locator('.map-picked').first().boundingBox();
  assert(Math.abs(pin.y - restored.y) < 2 && Math.abs(pin.x - restored.x) < 2);
  await page.click('.map-collapse');
  await visible('#status');
  await page.goto(shared);
  await atDetail();
  assert.equal(await page.locator('.sname').innerText(), address);
  const english = home + 'en/';
  const hash = new URL(shared).hash;
  await page.goto(english + '?openExternalBrowser=1&utm_source=chat&map=0' + hash);
  await atDetail();
  await checkSharing(page, english + hash);
  assert.deepEqual(errors, []);
  console.log('PASS: navigation, focus, filters, map and shared links at ' + width + 'x' + height);
  await page.close();
}

(async () => {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try {
    for (const [width, height] of [[320, 568], [390, 844], [1280, 800]]) await testNavigation(browser, width, height);
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });

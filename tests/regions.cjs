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

// Exercise the published bytes, including SHA-256 verification, even during a real outage.
function snapshot(slug) {
  const raw = readFileSync(join(root, 'data/tw', slug + '.json'));
  const published = JSON.parse(readFileSync(join(root, 'data/tw', slug + '.status.json')));
  const { stops } = JSON.parse(raw);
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
  return { status, districts, scheduled, uncertain, geocoded };
}

async function selectStop(page, [address, district]) {
  await page.locator('#districtChoices').getByRole('button', { name: district, exact: true }).click();
  await page.waitForSelector('#q:enabled');
  assert.equal(await page.inputValue('#city'), district);
  await page.fill('#q', '無此清運點XYZ');
  assert.equal(await page.locator('.stop-item').count(), 0);
  await page.fill('#q', address.replace(/\s+/g, ' '));
  const items = page.locator('.stop-item');
  const index = await items.evaluateAll((rows, text) => rows.findIndex(row => row.dataset.addr === text), address);
  assert(index >= 0, district + ' cannot find ' + address);
  const result = items.nth(index);
  assert.equal(await result.getAttribute('data-city'), district);
  await result.click();
  assert.equal(await page.textContent('.sname'), address);
  assert(decodeURIComponent(page.url()).includes(district + '~'));
}

async function checkRegion(page, slug, { scheduled, uncertain, districts, geocoded }) {
  await page.waitForSelector('#districtChoices button');
  assert.equal(page.url(), home + slug + '/');
  assert(await page.evaluate(() => window.opener === null));
  assert.equal(await page.getAttribute('main', 'data-region'), slug);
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
  assert.match(await page.textContent('.countdown .big'), /\d/);
  assert(await page.locator('#alarmBtn').isVisible());
  assert(await page.locator('.wtable .wt-on').count() > 0);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), slug + ' overflows');
  await page.click('#saveStop');
  const shared = page.url();
  await page.reload();
  await page.waitForSelector('.countdown');
  assert.equal(page.url(), shared);
  assert.equal(await page.textContent('.fav-name'), scheduled[0]);
  assert.equal(await page.getAttribute('#saveStop', 'aria-pressed'), 'true');
}

async function paused(page) {
  await page.waitForSelector('main.paused #retrySync');
  assert.match(await page.textContent('#syncNote'), /暫停/);
  assert(await page.locator('#officialSource').isVisible());
  assert(await page.locator('.workspace').evaluate(el => el.inert));
  assert.equal(await page.locator('.countdown:visible, #alarmBtn:visible, .fav-open:visible, #q:visible').count(), 0);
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
    for (const slug of slugs) {
      await taipei.click('#cityPicker');
      const [city] = await Promise.all([
        taipei.waitForEvent('popup'),
        taipei.click('#cityDialog a[href="' + slug + '/"]')
      ]);
      await checkRegion(city, slug, fixtures.get(slug));
      override = { ok: false };
      await city.evaluate(() => dispatchEvent(new Event('online')));
      await paused(city);
      await city.close();
      override = {};
      assert.equal(taipei.url(), original);
      assert.equal(await taipei.inputValue('#q'), '復興南路');
      assert(await taipei.locator('#cityDialog').isHidden());
    }
    await taipei.reload();
    assert.equal(await taipei.textContent('.fav-name'), address);

    // A saved stop must not bypass validation on an initial visit or a retry.
    const page = await context.newPage();
    const url = home + slugs[0] + '/';
    for (override of [
      { ok: false }, { checked: iso(-3600000), expires: iso(-1) },
      { version: '0'.repeat(64) }, { count: 1 + fixtures.get(slugs[0]).status.count }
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
    await context.clock.setFixedTime(new Date(fixtures.get(slugs[0]).status.expires));
    await paused(page);
    assert.deepEqual(errors, []);
    console.log('PASS: ' + slugs.length + ' city pages, district search, separate favorites, invalid and changed schedules');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

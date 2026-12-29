const assert = require('node:assert/strict');
const { join } = require('node:path');
const { chromium } = require('playwright');
const { serveTaipeiStatus } = require('./health.cjs');

const city = '中正區';
const stops = [
  // Tuesday garbage, Thursday recycling, at the same stop and time.
  ['分流路1號', '測試里', '19:30', 121.51, 25.03, '0010000', '0000100', '0000000', '甲線', '19:33'],
  ['跨日路2號', '測試里', '24:11', 121.51, 25.03, '0000000', '0010000', '0000000', '乙線', '24:13'],
  ['待確認路3號', '測試里', '19:30', 121.51, 25.03, '0000000', '0000100', '0000000', '丙線', '19:35', true]
];

async function main() {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try {
    const page = await browser.newPage({
      viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true,
      timezoneId: 'America/Los_Angeles', serviceWorkers: 'block'
    });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => route.abort());
    await page.route('http://localhost/**', route => {
      const path = decodeURIComponent(new URL(route.request().url()).pathname).replace(/\/$/, '/index.html');
      return route.fulfill({ path: join(__dirname, '..', path) });
    });
    await serveTaipeiStatus(page, {
      index: { updated: '2026/12/01', total: stops.length, cities: [{ name: city, n: stops.length }] },
      [city]: { stops }
    });
    let attempts = 0;
    await page.route('http://localhost/data/' + encodeURIComponent(city) + '.json*', route =>
      ++attempts === 1 ? route.fulfill({ status: 503, body: '' }) : route.fallback());
    await page.addInitScript(({ city, stop }) => {
      window.sent = [];
      window.Notification = class {
        static permission = 'granted';
        constructor(title, options) { window.sent.push(options.body); }
      };
      window.AudioContext = window.webkitAudioContext = undefined;
      Object.defineProperty(navigator, 'vibrate', { value: () => false });
      Object.defineProperty(navigator, 'serviceWorker', { value: undefined });
      const favorite = { city, village: stop[1], name: stop[0], stopKey: [stop[0], stop[2], stop[8]].join('|') };
      localStorage.setItem('tpe-trash-favs', JSON.stringify([favorite]));
      localStorage.setItem('tpe-trash-alarm', JSON.stringify({ city, stopKey: favorite.stopKey }));
      localStorage.setItem('tpe-trash-cal', JSON.stringify({ types: ['r'], lead: 5 }));
    }, { city, stop: stops[0] });
    const at = stamp => page.clock.setFixedTime(new Date('2026-12-' + stamp + ':00+08:00'));
    const alarm = () => page.evaluate(() => JSON.parse(localStorage.getItem('tpe-trash-alarm')));
    const sent = () => page.evaluate(() => { checkAlarm(); checkAlarm(); return window.sent; });
    const toggle = page.locator('#alarmBtn');
    const open = async stop => {
      await page.waitForFunction(() => document.activeElement.closest('#favPanel'));
      await page.fill('#q', stop[0]);
      await page.locator('.stop-item', { hasText: stop[0] }).click();
      assert.equal(await page.locator('.sname').innerText(), stop[0]);
    };

    await at('01T19:25');
    await page.goto('http://localhost/');
    const favorite = page.locator('.fav-open');
    await favorite.filter({ hasText: '點此重試' }).waitFor();
    assert.deepEqual(await sent(), []);
    assert.equal(attempts, 1, 'alarm polling must not repeatedly fetch a failed district');
    await favorite.click();
    await toggle.waitFor();
    assert.equal(attempts, 2);
    assert.equal(await page.locator('.sname').innerText(), stops[0][0]);
    assert.match(await favorite.innerText(), /19:30/);
    assert.doesNotMatch(await favorite.innerText(), /重試|載入中/);
    assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await sent(), [], 'a recycling reminder must skip garbage-only Tuesday');
    assert.equal((await alarm()).firedFor, undefined);

    await toggle.click();
    await page.locator('.cal-opts summary').click();
    const recycling = page.locator('input[data-type="r"]');
    await recycling.uncheck();
    await page.locator('.cal-opts summary').click();
    await toggle.click();
    assert.match(await page.locator('#toast').innerText(), /勾選至少一個項目/);
    assert(await recycling.isVisible());
    assert.equal(await alarm(), null);
    await recycling.check();
    await toggle.click();
    assert.deepEqual(await sent(), []);
    const food = page.locator('input[data-type="f"]');
    await food.check();
    assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
    await recycling.uncheck();
    assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
    assert.equal(await alarm(), null, 'food only cannot keep a garbage/recycling reminder armed');
    assert.match(await page.locator('#toast').innerText(), /已取消本頁提醒/);
    await food.uncheck();
    await recycling.check();
    assert.equal(await alarm(), null, 'choosing a type again should not auto-enable a cancelled alert');

    await page.click('#backToResults');
    await open(stops[1]);
    await toggle.click();
    await at('02T00:05');
    assert.deepEqual(await sent(), [], 'six minutes is outside a five-minute lead');
    await at('02T00:06');
    const messages = await sent();
    assert.equal(messages.length, 1, 'Tuesday 24:11 is Wednesday 00:11, notified only once');
    assert.match(messages[0], /跨日路2號.*00:11/);
    assert.match(await page.locator('#toast').innerText(), /5 分鐘後到/);

    await at('03T19:25');
    await favorite.click();
    await toggle.click();
    assert.match((await sent())[1], /分流路1號.*19:30/);
    await page.click('#backToResults');
    await open(stops[2]);
    assert.equal(await toggle.count(), 0);
    // Simulate an alarm saved before this stop was marked unconfirmed.
    await page.evaluate(city => {
      localStorage.setItem('tpe-trash-alarm', JSON.stringify({ city, stopKey: stopKey(selStop) }));
    }, city);
    assert.equal((await sent()).length, 2);
    assert.equal((await alarm()).firedFor, undefined);
    assert.deepEqual(errors, []);
    console.log('PASS: favorite recovery, reminder types, empty selection, lead time, midnight, duplicates and unconfirmed stops');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

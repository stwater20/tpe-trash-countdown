const assert = require('node:assert/strict');
const { join } = require('node:path');
const { chromium } = require('playwright');
const { serveTaipeiStatus } = require('./health.cjs');

// Tuesday runs only. 24:xx is on Wednesday in Taipei, still Tuesday in Los Angeles.
function run(address, at, leave, unknown = false) {
  return [address, '測試里', at, 121.51, 25.03, '0010000', '0000000', '0000000', '測試線', leave, unknown];
}
const stops = [
  run('湖畔路同站', '16:00', '16:05'),
  run('湖畔路同站', '23:30', '23:35'),
  run('湖畔路停靠中', '23:10', '23:14'),
  run('湖畔路已離站', '23:05', '23:11'),
  run('湖畔路無離站時間', '23:09', null),
  run('湖畔路待確認', '23:25', '23:28', true),
  run('湖畔路整點界線', '24:11', '24:13'),
  run('湖畔路界線外', '24:12', '24:15'),
  ...Array.from({ length: 123 }, (_, i) => run('長街' + (i + 1) + '號', '18:00', '18:05'))
];

async function main() {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true,
      timezoneId: 'America/Los_Angeles', serviceWorkers: 'block'
    });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://**', route => route.abort());
    await page.route('http://localhost/**', route => {
      const path = decodeURIComponent(new URL(route.request().url()).pathname).replace(/\/$/, '/index.html');
      return route.fulfill({ path: join(__dirname, '..', path) });
    });
    await serveTaipeiStatus(page, {
      index: { updated: '2026/12/01', total: stops.length, cities: [{ name: '中正區', n: stops.length }] },
      '中正區': { stops }
    });
    const rows = page.locator('.stop-item');
    const filter = name => page.locator('#timeFilter button[data-window="' + name + '"]');
    const query = page.locator('#q');
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('tpe-trash-favs')));
    const match = async names => {
      const addresses = await rows.evaluateAll(items => items.map(item => item.dataset.addr));
      assert.deepEqual(addresses.sort(), names.map(s => '湖畔路' + s).sort());
      assert.match(await page.locator('#timeCount').innerText(), new RegExp('\\b' + names.length + '\\b'));
    };
    const back = async keyword => {
      await page.click('#backToResults');
      await page.waitForFunction(() => document.activeElement.matches('.stop-item.sel'));
      assert.equal(await query.inputValue(), keyword);
    };
    await page.clock.setFixedTime(new Date('2026-11-30T23:55:00+08:00'));
    await page.goto('http://localhost/');
    await query.fill('長街');
    const more = page.locator('#showMoreStops');
    await more.waitFor();
    assert.equal(await rows.count(), 60);
    await filter('hour').click();
    const next = page.locator('#nextMatch');
    assert.match(await next.innerText(), /明天 18:00/);
    await next.focus();
    await page.clock.setFixedTime(new Date('2026-12-01T00:00:00+08:00'));
    await next.filter({ hasText: '今天 18:00' }).waitFor();
    assert(await next.evaluate(el => document.activeElement === el));
    await next.click();
    assert.equal(await page.locator('.sname').innerText(), '長街1號');
    await page.click('#backToResults');
    await page.waitForFunction(() => document.activeElement.matches('#nextMatch'));
    assert.equal(await query.inputValue(), '長街');
    assert.equal(await filter('hour').getAttribute('aria-pressed'), 'true');
    assert.equal(await rows.count(), 0);
    await page.clock.setFixedTime(new Date('2026-12-01T15:59:00+08:00'));
    await filter('all').click();
    await more.click();
    assert.equal(await rows.count(), 120);
    await more.click();
    assert.equal(await rows.count(), 123);
    assert(await more.isHidden());
    await rows.last().click();
    assert.equal(await page.locator('.sname').innerText(), '長街123號');
    await back('長街');
    assert.equal(await page.locator('.stop-item.sel').getAttribute('data-addr'), '長街123號');

    await query.fill('湖畔路');
    const same = rows.filter({ hasText: '湖畔路同站' });
    await same.waitFor();
    assert.equal(await rows.count(), 7, 'two runs at the same location count as one stop');
    await same.click();
    assert.match(await page.locator('.route').innerText(), /16:00/);
    await page.click('#saveStop');
    const original = await saved();
    assert.match(original[0].stopKey, /16:00/);
    const alternative = page.locator('.fav-alternative');
    assert(await alternative.isHidden());
    await back('湖畔路');

    await page.clock.setFixedTime(new Date('2026-12-01T23:11:00+08:00'));
    await alternative.waitFor();
    assert.match(await alternative.innerText(), /23:30/);
    assert.match(await page.locator('.fav-time').innerText(), /16:00/);
    // Waking on the next service day can produce the very same label, but a different run.
    await page.clock.setFixedTime(new Date('2026-12-08T23:11:00+08:00'));
    await page.locator('#dayLead', { hasText: '12/8' }).waitFor({ state: 'attached' });
    await alternative.click();
    assert.match(await page.locator('.route').innerText(), /23:30/);
    assert.deepEqual(await saved(), original, 'previewing a later run must not replace the saved run');
    await page.click('#backToResults');
    await page.waitForFunction(() => document.activeElement.closest('#favPanel'));
    assert.equal(await query.inputValue(), '湖畔路');

    // An ended stop or a grace period without an official departure isn't an active stop.
    await filter('today').click();
    await match(['同站', '停靠中']);
    await filter('hour').click();
    await match(['同站', '停靠中', '整點界線']);
    assert.match(await rows.filter({ hasText: '停靠中' }).innerText(), /表定停靠中/);
    const midnight = rows.filter({ hasText: '整點界線' });
    assert.match(await midnight.innerText(), /明天[\s\S]*00:11/);
    await midnight.click();
    assert.match(await page.locator('.route').innerText(), /00:11/);
    await back('湖畔路');
    assert.equal(await filter('hour').getAttribute('aria-pressed'), 'true');
    await match(['同站', '停靠中', '整點界線']);

    // The selected filter must roll over without typing again or reloading.
    await filter('today').click();
    await page.clock.setFixedTime(new Date('2026-12-09T00:00:00+08:00'));
    await midnight.waitFor();
    await match(['整點界線', '界線外']);
    assert.match(await midnight.innerText(), /今天[\s\S]*00:11/);
    await page.clock.setFixedTime(new Date('2026-12-09T00:15:00+08:00'));
    const showAll = page.locator('#showAllTimes');
    await showAll.waitFor();
    assert.equal(await rows.count(), 0);
    await showAll.click();
    assert.equal(await filter('all').getAttribute('aria-pressed'), 'true');
    assert.equal(await query.inputValue(), '湖畔路');
    assert.equal(await rows.count(), 7);
    assert.match(await rows.filter({ hasText: '湖畔路待確認' }).innerText(), /收運項目待確認/);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log('PASS: time windows, midnight rollover, pagination, return navigation and same-stop alternatives');
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

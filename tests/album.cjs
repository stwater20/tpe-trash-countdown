const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');
const { serveTaipeiStatus } = require('./health.cjs');

const root = join(__dirname, '..');
const home = 'http://localhost/';
const album = home + 'trucks/';
const site = 'https://tpe-trash-countdown.sectools.tw/';
const stamp = 'tpe-trash-stamp/';

async function fits(page) {
  for (const [width, height] of [[1280, 800], [390, 844], [320, 568]]) {
    await page.setViewportSize({ width, height });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      [...document.querySelectorAll('dialog[open]')].every(el => el.scrollWidth <= el.clientWidth)),
      page.url() + ' overflows at ' + width);
  }
}

async function badges(page, count) {
  await page.click('#achievements');
  await page.waitForSelector('#badges[open]');
  assert.equal(await page.locator('#badges .badge').count(), 6);
  assert.equal(await page.locator('#badges .badge.earned').count(), count);
}

async function checkFooter(page) {
  await page.evaluate(() => {
    const ad = document.createElement('ins');
    ad.dataset.anchorShown = 'true';
    ad.style.cssText = 'position:fixed;bottom:0;left:0;right:0;z-index:9999;height:180px';
    document.body.append(ad);
    scrollTo(0, document.documentElement.scrollHeight);
  });
  assert(await page.locator('footer a').evaluateAll(links => links.every(link => {
    const box = link.getBoundingClientRect();
    return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest('a') === link;
  })));
  await page.locator('ins[data-anchor-shown]').evaluate(ad => ad.remove());
}

async function share(page, slug, progress = false) {
  const url = site + 'trucks/' + (slug === 'album' ? '' : slug + '/');
  const image = 'assets/postcards/' + slug + '.png';
  assert.equal(await page.getAttribute('link[rel=canonical]', 'href'), url);
  assert.equal(await page.getAttribute('meta[property="og:image"]', 'content'), site + image);
  await page.click(progress ? '#shareProgress' : '#share');
  await page.waitForSelector('#shareSheet[open]');
  await fits(page);
  assert(await page.locator('#shareText').evaluate(el => el.readOnly));
  const text = await page.inputValue('#shareText');
  assert(text.includes(url));
  assert.doesNotMatch(text, /private-query|private-stop|localhost/);
  if (progress) {
    assert.match(text, /\b1\b/);
    assert.doesNotMatch(text, /taichung|[臺台]中|珍奶/);
    const link = page.locator('#shareSheet a[download="taiwan-trucks-1.png"]');
    await link.waitFor();
    const png = Buffer.from((await link.getAttribute('href')).split(',')[1], 'base64');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 820]);
  } else {
    assert.equal(await page.locator('#shareSheet a[download]').evaluate(el => el.pathname), '/' + image);
  }
  const line = new URL(await page.getAttribute('#line', 'href'));
  assert.equal(line.hostname, 'social-plugins.line.me');
  assert.equal(line.searchParams.get('url'), url);
  assert.equal(line.searchParams.get('text') + '\n' + url, text);
  await page.evaluate(() => { window.copied = ''; });
  await page.click('#copy');
  await page.waitForFunction(() => window.copied);
  const copied = await page.evaluate(() => window.copied);
  assert(copied === text || (!progress && copied === url));
  await page.keyboard.press('Escape');
  await page.waitForSelector('#shareSheet', { state: 'hidden' });
}

async function checkBonus(page, cities, requests) {
  const last = cities.at(-1);
  await page.evaluate(([prefix, slug]) => {
    localStorage.removeItem(prefix + slug);
    localStorage.setItem(prefix + 'sectools', '1'); // A bogus stamp must not bypass the unlock rule.
  }, [stamp, last]);
  await page.goto(album + last + '/');
  const recipient = await page.context().newPage();
  await recipient.goto(album + '#bonus');
  await recipient.waitForSelector('#reward[open] #rewardHint');
  assert.equal(await recipient.innerText('#count'), '18');
  assert(await recipient.locator('#rewardPrize').isHidden());
  await recipient.keyboard.press('Escape');
  await recipient.click('#bonusCard');
  await recipient.waitForSelector('#reward[open] #rewardHint');
  await fits(recipient);
  await recipient.keyboard.press('Escape');

  await page.click('#collect');
  await recipient.waitForFunction(() => document.getElementById('count').textContent === '19');
  assert.equal(requests.length, 0, 'only request the secret art when the unlocked prize is opened');
  await page.click('#bonusNotice');
  await page.waitForSelector('#reward[open] #rewardPrize');
  await fits(page);
  await page.locator('#rewardArt').evaluate(img => img.decode());
  assert(requests.length > 0);
  // Browser-managed downloads bypass the mocked localhost server. Read the same
  // URL through the page's HTTP route so we can compare the actual PNG bytes.
  const png = await page.locator('#saveBonus[download]').evaluate(async a => {
    const response = await fetch(a.href);
    return Array.from(new Uint8Array(await response.arrayBuffer()));
  });
  assert.deepEqual(Buffer.from(png), readFileSync(join(root, 'assets/postcards/sectools.png')));
  await page.click('#shareBonus');
  await page.waitForSelector('#shareSheet[open]');
  const text = await page.inputValue('#shareText');
  assert.match(text, /SecTools\.tw/);
  assert(text.endsWith(site + 'trucks/#bonus'));
  assert.doesNotMatch(text, /localhost|private-/);
  assert(!text.includes(last));
  assert(await page.locator('#shareText').evaluate(el => el.readOnly));

  await badges(recipient, 6);
  await recipient.click('#bonusBadge.earned');
  await recipient.waitForSelector('#reward[open] #rewardPrize');
  const privacy = await page.context().newPage();
  await privacy.goto(home + 'privacy/');
  await privacy.click('#manage summary');
  await privacy.click('#erase');
  await recipient.waitForFunction(() => document.getElementById('count').textContent === '0');
  assert(await recipient.locator('#rewardPrize').isHidden(), 'clearing stamps in another tab relocks the reward');
  await page.waitForSelector('#shareSheet', { state: 'hidden' });
  await privacy.close();
  await recipient.close();
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  try {
    const context = await browser.newContext({
      viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true,
      serviceWorkers: 'block', reducedMotion: 'reduce'
    });
    context.setDefaultTimeout(6000);
    const errors = [], bonusRequests = [];
    context.on('request', req => {
      if (new URL(req.url()).pathname === '/assets/postcards/sectools.png') bonusRequests.push(req.url());
    });
    context.on('page', page => page.on('pageerror', e => errors.push(page.url() + ' ' + e.message)));
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== new URL(home).origin) return route.abort();
      const path = decodeURIComponent(url.pathname).replace(/\/$/, '/index.html');
      return route.fulfill({ path: join(root, path) });
    });
    await serveTaipeiStatus(context);
    await context.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { async writeText(text) { window.copied = text; } }
    }));

    const page = await context.newPage();
    await page.goto(album);
    await fits(page);
    await checkFooter(page);
    const cards = page.locator('.card[data-city]');
    const cities = await cards.evaluateAll(links => links.map(a => a.dataset.city));
    assert.equal(new Set(cities).size, 19);
    assert.deepEqual(await cards.evaluateAll(links => links.map(a => a.href)), cities.map(s => album + s + '/'));
    for (const slug of ['album', ...cities, 'sectools']) {
      const png = readFileSync(join(root, 'assets/postcards', slug + '.png'));
      assert.equal(png.toString('ascii', 1, 4), 'PNG');
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630], slug);
    }
    await page.evaluate(prefix => {
      localStorage.setItem(prefix + 'unknown', '1');
      localStorage.setItem(prefix + 'taipei', '0');
      localStorage.setItem(prefix + 'taichung', 'invalid');
    }, stamp);
    const suffix = '?q=private-query#private-stop';
    await page.goto(album + suffix);
    assert.equal(await page.innerText('#count'), '0');
    await badges(page, 0);
    await fits(page);
    await page.keyboard.press('Escape');
    await share(page, 'album');
    await page.click('[data-filter="中部"]');
    assert(await page.locator('#bonusCard').isHidden());
    const center = await page.locator('.card:visible').evaluateAll(list => list.map(a => a.dataset.city));
    assert.deepEqual(center.sort(), ['miaoli', 'taichung', 'yunlin']);
    await page.click('.card[data-city="taichung"]');
    await page.waitForURL(album + 'taichung/');
    await page.goto(album + 'taichung/' + suffix);
    await fits(page);
    await checkFooter(page);
    await share(page, 'taichung');
    const stored = slug => page.evaluate(key => localStorage.getItem(key), stamp + slug);
    assert.notEqual(await stored('taichung'), '1', 'previewing or sharing should not collect a stamp');
    await page.click('#collect');
    assert.equal(await stored('taichung'), '1');
    await page.goto(album);
    assert.equal(await page.innerText('#count'), '1');
    assert.equal(await page.locator('.card.is-collected').getAttribute('data-city'), 'taichung');
    await page.click('[data-filter="missing"]');
    assert.equal(await page.locator('.card:visible').count(), cities.length - 1);
    assert(await page.locator('.card.is-collected').isHidden());
    await page.click('[data-filter="all"]');
    assert.equal(await page.locator('.card:visible').count(), cities.length);
    await badges(page, 1);
    await share(page, 'album', true);
    await share(page, 'album'); // No progress or personalized image carried over.

    // Opening the album in a new tab must leave the current query intact.
    await page.goto(home);
    const regions = await page.locator('#cityDialog a').evaluateAll(links => links.map(a => a.pathname.slice(1, -1)));
    assert.deepEqual([...cities].sort(), ['taipei', ...regions].sort());
    await page.fill('#q:enabled', '復興南路');
    const [tab] = await Promise.all([page.waitForEvent('popup'), page.locator('.album-link').first().click()]);
    await tab.waitForURL(album);
    assert.equal(await tab.innerText('#count'), '2');
    assert.equal(await stored('taipei'), '1');
    assert.equal(await page.inputValue('#q'), '復興南路');
    await tab.close();
    await page.goto(home + 'new-taipei/');
    assert.equal(await stored('new-taipei'), '1');
    assert.equal(await page.locator('.album-link').first().evaluate(a => a.href), album);

    // Complete the central region, then all four regions.
    for (const [slugs, earned] of [[center, 2], [cities, 6]]) {
      await page.evaluate(([prefix, ids]) => {
        for (const id of ids) localStorage.setItem(prefix + id, '1');
      }, [stamp, slugs]);
      await page.goto(album);
      await badges(page, earned);
      await page.keyboard.press('Escape');
    }
    assert.equal(await page.innerText('#count'), String(cities.length));
    assert.equal(await page.locator('.card.is-collected').count(), cities.length);
    await page.click('#sendCard');
    assert.match(await page.inputValue('#shareText'), /19 \/ 19/);
    await page.keyboard.press('Escape');
    await page.click('[data-filter="missing"]');
    assert(await page.locator('#sendCard').isHidden());
    assert(await page.locator('#bonusCard').isHidden());
    assert.equal(await page.locator('.card:visible').count(), 0);
    await checkBonus(page, cities, bonusRequests);

    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Blocked', 'SecurityError'); }
    }));
    await page.goto(album + 'taipei/');
    await page.click('#collect');
    await page.waitForSelector('#storageNote');
    assert(await page.locator('#collect').evaluate(el => el.disabled ||
      el.getAttribute('aria-pressed') === 'true' || /已收[集藏]|已集章/.test(el.textContent)));
    assert.deepEqual(errors, []);
    console.log('PASS: truck album, stamp persistence, achievements, private sharing, postcards and blocked storage');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

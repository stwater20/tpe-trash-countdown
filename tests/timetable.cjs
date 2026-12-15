const assert = require("node:assert/strict");
const { join } = require("node:path");
const { chromium } = require("playwright");

async function main() {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 700 }, hasTouch: true, isMobile: true,
      reducedMotion: "reduce", serviceWorkers: "block"
    });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.setDefaultTimeout(5000);
    await page.route("http://localhost/**", route => {
      const file = decodeURIComponent(new URL(route.request().url()).pathname).replace(/\/$/, "/index.html");
      return route.fulfill({ path: join(__dirname, "..", file) });
    });
    await page.clock.setFixedTime(new Date("2026-12-01T11:31:00Z")); // Tuesday 19:31 in Taipei
    await page.goto("http://localhost/大安區/");
    const filter = page.locator("#filter");
    const list = page.locator("#stopList");
    const results = list.locator("tbody tr:visible");
    const count = await results.count();
    const nearTop = () => page.waitForFunction(() => {
      const y = document.querySelector("#filter").getBoundingClientRect().top;
      return y >= 0 && y <= 20;
    });
    const fits = async () => assert(await page.evaluate(() => {
      const list = document.querySelector("#stopList");
      return document.documentElement.scrollWidth <= innerWidth && list.scrollWidth <= list.clientWidth;
    }), page.url());

    await filter.tap();
    await nearTop();
    await filter.fill("台北市大安區誠安里復興南路一段１３２號");
    assert.equal(await results.count(), 1);
    assert.match(await page.locator("#jumpNext").innerText(), /21:03/);
    assert.match(await results.innerText(), /21:05/);
    for (const item of [page.locator("#clearFilter"), page.locator("#jumpNext"), page.locator("#backToSearch"),
      results.locator("a").first(), results.locator("a").last()]) {
      const box = await item.boundingBox();
      assert(box.width >= 44 && box.height >= 44, await item.innerText());
    }
    await fits();
    await filter.fill("查無結果");
    assert(await page.locator("#filterEmpty").isVisible());
    await page.locator("#clearFilter").tap();
    assert(await filter.evaluate(el => el === document.activeElement));
    assert.equal(await filter.inputValue(), "");
    assert.equal(await results.count(), count);

    // The action receiving keyboard focus must sit below the sticky header in both scroll containers.
    for (const [width, height] of [[320, 700], [568, 320], [720, 900], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await page.locator("#jumpNext").tap();
      await page.waitForFunction(() => {
        const target = document.activeElement.closest(".stops tr.next");
        if (!target) return false;
        const rect = target.getBoundingClientRect();
        const header = document.querySelector(".stops thead").getBoundingClientRect();
        const list = document.querySelector("#stopList").getBoundingClientRect();
        return rect.top >= Math.max(0, header.bottom) - 1 && rect.bottom <= Math.min(innerHeight, list.bottom) + 1;
      });
      await fits();
      await page.locator("#backToSearch").tap();
      await nearTop();
      assert(await filter.evaluate(el => el === document.activeElement));
    }

    await page.setViewportSize({ width: 360, height: 780 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("http://localhost/大安區/復興南路/");
    await filter.fill("二段10號");
    await filter.press("Enter");
    await nearTop();
    assert(await list.evaluate(el => el === document.activeElement));
    await page.locator("#backToSearch").tap();
    assert.equal(await filter.inputValue(), "二段10號");
    await filter.press("Escape");
    assert.equal(await filter.inputValue(), "");
    await page.locator(".cta").click();
    await nearTop();
    await page.goto("http://localhost/北投區/永和里/");
    await filter.fill("宏盛天母公園");
    assert.match(await results.innerText(), /資源回收.*週二、五/);
    await fits();
    assert.deepEqual(errors, []);
    console.log("PASS: mobile timetable search, touch targets, keyboard, focus, sticky header and nested scrolling");
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

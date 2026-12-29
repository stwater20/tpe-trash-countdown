const assert = require("node:assert/strict");
const { join } = require("node:path");
const { chromium } = require("playwright");
const { serveTaipeiStatus, taipeiStatus } = require("./health.cjs");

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
    await serveTaipeiStatus(page);
    await page.clock.setFixedTime(new Date("2026-12-01T11:31:00Z")); // Tuesday 19:31 in Taipei
    await page.goto("http://localhost/大安區/");
    await page.locator("#jumpNext").waitFor();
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
    await filter.fill("臺北市大安區誠安里復興南路一段一三二號");
    assert.equal(await results.count(), 1);
    await filter.fill("誠安里 復興南路 32號");
    assert.equal(await results.filter({ hasText: "132號" }).count(), 0);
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

    // Cached district, village and street pages stay searchable even when their
    // HTML no longer represents the currently verified timetable.
    const stamp = taipeiStatus();
    const start = Date.parse("2026-12-01T11:31:00Z");
    let mode;
    await page.route("http://localhost/data/index.status.json*", route => {
      if (mode === "unavailable") return route.abort();
      const current = stamp(start);
      if (mode === "failed") current.ok = false;
      if (mode === "mismatch") current.files = { ...current.files, "大安區": "0".repeat(64) };
      if (mode === "expired") current.expires = new Date(start).toISOString();
      if (mode === "short") current.expires = new Date(start + 3000).toISOString();
      return route.fulfill({ json: current });
    });
    const paused = async () => {
      await page.locator("#today.warn").waitFor();
      assert.match(await page.locator("#today").innerText(), /僅供參考/);
      assert.equal(await page.locator(".next, .badge, #jumpNext:visible").count(), 0);
      assert.doesNotMatch(await page.locator("#filterCount").innerText(), /今天已無/);
    };
    for (const [failure, path] of [
      ["failed", "大安區/"], ["expired", "大安區/誠安里/"],
      ["mismatch", "大安區/復興南路/"], ["unavailable", "大安區/"]
    ]) {
      mode = failure;
      await page.goto("http://localhost/" + path);
      await paused();
      await filter.fill("復興南路一段１３２號");
      assert.equal(await results.count(), 1);
      assert.match(await results.innerText(), /21:03/);
      await paused();
    }

    mode = "short";
    const resume = () => page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
    await resume();
    await page.locator("#jumpNext").waitFor();
    assert.match(await page.locator("#jumpNext").innerText(), /21:03/);
    await page.clock.setFixedTime(new Date(start + 4000));
    await paused();
    mode = "ok";
    await resume();
    await page.locator("#jumpNext").waitFor();
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await paused();
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.locator("#jumpNext").waitFor();
    assert.equal(await filter.inputValue(), "復興南路一段１３２號");
    assert.equal(await results.locator(".badge").innerText(), "下一班");
    assert.deepEqual(errors, []);
    console.log("PASS: mobile timetable search, touch targets, keyboard, focus, nested scrolling, status expiry and recovery");
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

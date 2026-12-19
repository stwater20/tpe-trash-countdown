const assert = require("node:assert/strict");
const { join } = require("node:path");
const { chromium } = require("playwright");
const { serveTaipeiStatus } = require("./health.cjs");

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, serviceWorkers: "block"
    });
    page.setDefaultTimeout(5000);
    const external = [], errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin !== "http://localhost") {
        external.push(url.origin);
        return route.abort();
      }
      const path = decodeURIComponent(url.pathname).replace(/\/$/, "/index.html");
      return route.fulfill({ path: join(__dirname, "..", path) });
    });
    await serveTaipeiStatus(page);
    for (const path of ["en/", "vi/", "id/", "大安區/民輝里/", "停收日曆/", "行人清潔箱/", ""]) {
      await page.goto("http://localhost/" + path);
      const privacy = page.locator('footer a[href$="privacy/"]');
      assert.equal(await privacy.evaluate(a => a.href), "http://localhost/privacy/");
      const tools = page.locator('a[href="https://sectools.tw/tools"]');
      assert.equal(await tools.count(), 1);
      assert(await tools.isVisible());
      assert(await tools.evaluate(a => a.target === "_blank" && a.relList.contains("noreferrer")));
      if (await page.locator("#q").count()) {
        const support = path === "en/" ? "https://sectools.tw/en/support" : "https://sectools.tw/support";
        const coffee = page.locator('a[href="' + support + '"]');
        assert(await coffee.isVisible(), path);
        assert(await coffee.evaluate(a => a.target === "_blank" && a.relList.contains("noreferrer")));
        assert((await coffee.boundingBox()).height >= 44, path);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path);
      }
      // The production mobile anchor can be taller than the padding supplied by the ad script.
      if (path === "" || path === "大安區/民輝里/") {
        for (const [width, height, overlay] of [[320, 568, 180], [390, 844, 258]]) {
          await page.setViewportSize({ width, height });
          await page.evaluate(px => {
            const banner = document.querySelector("#testOverlay") || document.createElement("ins");
            banner.id = "testOverlay";
            banner.dataset.anchorShown = "true";
            banner.style.cssText = "position:fixed;inset:auto 0 0;z-index:9999;height:" + px + "px";
            document.body.append(banner);
            scrollTo(0, document.documentElement.scrollHeight);
          }, overlay);
          assert(await page.locator("footer a").evaluateAll(links => links.every(a => {
            const { x, y, width, height } = a.getClientRects()[0];
            return document.elementFromPoint(x + width / 2, y + height / 2)?.closest("a") === a;
          })), path + " footer must stay tappable at " + width);
        }
      }
    }
    await page.locator('footer a[href="privacy/"]').click();
    await page.waitForURL("http://localhost/privacy/");
    assert(await page.getByRole("heading", { name: "隱私權聲明", exact: true }).isVisible());
    assert(await page.locator("article a").count() > 4);
    assert.equal(await page.locator('article a[href="../trucks/"]').evaluate(a => a.href), "http://localhost/trucks/");
    const settings = ["tpe-trash", "tpe-trash-cal", "tpe-trash-favs", "tpe-trash-alarm"];
    const keys = ["", "regional/taichung/", "regional/kaohsiung/", "regional/new-taipei/"]
      .flatMap(prefix => settings.map(key => prefix + key));
    keys.push("tpe-trash-stamp/taipei", "tpe-trash-stamp/new-taipei", "tpe-trash-stamp/hsinchu-county");
    const preserved = [
      "another-app", "tpe-trash-unrelated", "tpe-trash-alarm-backup", "other/tpe-trash",
      "tpe-trash-stamp/", "tpe-trash-stamp/taipei/backup", "other/tpe-trash-stamp/taipei",
      "tpe-trash-stamp/-taipei", "tpe-trash-stamp/taipei-v2", "tpe-trash-stamp-backup/taipei",
      "regional/taichung/tpe-trash-cal-v2", "regional/kaohsiung/tpe-trash-favs/backup",
      "regional/new-taipei/other-tpe-trash", "regional//tpe-trash", "regional/new-taipei/tpe-trash-",
      "regional/taichung/other/tpe-trash", "outside/regional/taichung/tpe-trash-alarm",
    ];
    await page.evaluate(names => {
      for (const name of names) localStorage.setItem(name, "keep");
    }, [...keys, ...preserved]);
    await page.locator('a[href="#settings"]').click();
    assert.match(await page.locator("#manage summary").innerText(), /所有縣市.*集章/);
    await page.locator("#manage summary").click();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert(await page.evaluate(keys => keys.every(k => localStorage.getItem(k) === "keep"), keys));
    await page.locator("#erase").click();
    assert.match(await page.locator("#erased").innerText(), /已清除.*所有縣市.*集章/);
    assert(await page.locator("#erase").isDisabled());
    assert(await page.evaluate(keys => keys.every(k => localStorage.getItem(k) === null), keys));
    assert(await page.evaluate(names => names.every(k => localStorage.getItem(k) === "keep"), preserved));
    await page.addInitScript(() => Object.defineProperty(window, "localStorage", {
      get() { throw new DOMException("Blocked", "SecurityError"); }
    }));
    await page.goto("http://localhost/privacy/");
    await page.locator("#manage summary").click();
    await page.locator("#erase").click();
    assert.match(await page.locator("#erased").innerText(), /無法存取/);
    assert.deepEqual(external, []);
    assert.deepEqual(errors, []);
    console.log("PASS: privacy and SecTools links, no automatic redirects, selective local settings removal");
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

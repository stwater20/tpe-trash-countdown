const assert = require("node:assert/strict");
const { join } = require("node:path");
const { chromium } = require("playwright");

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
    for (const path of ["en/", "vi/", "id/", "大安區/民輝里/", "停收日曆/", "行人清潔箱/", ""]) {
      await page.goto("http://localhost/" + path);
      const privacy = page.locator('footer a[href$="privacy/"]');
      assert.equal(await privacy.evaluate(a => a.href), "http://localhost/privacy/");
      const tools = page.locator('a[href="https://sectools.tw/tools"]');
      assert.equal(await tools.count(), 1);
      assert(await tools.isVisible());
      assert(await tools.evaluate(a => a.target === "_blank" && a.relList.contains("noreferrer")));
      if (await page.locator("#q").count()) {
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path);
      }
    }
    await page.locator('footer a[href="privacy/"]').click();
    await page.waitForURL("http://localhost/privacy/");
    assert(await page.getByRole("heading", { name: "隱私權聲明", exact: true }).isVisible());
    assert.equal(await page.locator("article a").count() > 4, true);
    const keys = ["tpe-trash", "tpe-trash-cal", "tpe-trash-favs", "tpe-trash-alarm"];
    await page.evaluate(keys => {
      for (const key of [...keys, "another-app", "tpe-trash-unrelated"]) localStorage.setItem(key, "keep");
    }, keys);
    await page.locator('a[href="#settings"]').click();
    await page.locator("#manage summary").click();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert(await page.evaluate(keys => keys.every(k => localStorage.getItem(k) === "keep"), keys));
    await page.locator("#erase").click();
    assert.match(await page.locator("#erased").innerText(), /已清除/);
    assert(await page.evaluate(keys => keys.every(k => localStorage.getItem(k) === null), keys));
    assert(await page.evaluate(() => ["another-app", "tpe-trash-unrelated"].every(k => localStorage.getItem(k) === "keep")));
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

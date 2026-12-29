const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { join } = require("node:path");
const { chromium } = require("playwright");
const { serveTaipeiStatus } = require("./health.cjs");

async function main() {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 780 }, serviceWorkers: "block" });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.setDefaultTimeout(5000);
    await page.route("http://localhost/**", route => {
      const file = decodeURIComponent(new URL(route.request().url()).pathname).replace(/\/$/, "/index.html");
      return route.fulfill({ path: join(__dirname, "..", file) });
    });
    const now = Date.parse("2026-12-01T09:00:00Z");
    await page.clock.setFixedTime(new Date(now));
    await serveTaipeiStatus(page, {
      index: { cities: [{ name: "大安區", n: 1 }, { name: "信義區", n: 1 }], total: 2, updated: "2026-12-01" },
      大安區: { stops: [["臺北市大安區復興南路2段10號", "龍圖里", "19:30", 121.5435, 25.03277,
        "0110111", "0110111", "0110111", "瑞安-1 第1車", "19:35"]] },
      信義區: { stops: [["臺北市信義區松仁路10號", "興雅里", "19:40", 121.568, 25.039,
        "0110111", "0110111", "0110111", "信義-1 第1車", "19:45"]] }
    });
    await page.route("http://localhost/data/" + encodeURIComponent("信義區") + ".json*",
      route => route.fulfill({ status: 503, body: "unavailable" }), { times: 1 });
    await page.goto("http://localhost/");
    const rows = page.locator(".stop-item");
    await page.fill("#q:enabled", "路");
    await page.locator("#partialResults", { hasText: "信義區" }).waitFor();
    assert.equal(await rows.getAttribute("data-city"), "大安區");
    await page.click("#partialRetry");
    await page.locator('.stop-item[data-city="信義區"]').waitFor();
    assert.equal(await rows.count(), 2);
    assert.equal(await page.textContent("#partialResults"), "");
    assert(await page.locator("#partialRetry").isHidden());

    // Simulate a slow retry, then type a new query while the missing district loads.
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    let attempts = 0;
    await page.route("http://localhost/data/" + encodeURIComponent("信義區") + ".json*", async route => {
      if (++attempts === 1) return route.fulfill({ status: 503, body: "unavailable" });
      await pending;
      return route.fallback();
    });
    await page.reload();
    await page.fill("#q:enabled", "路");
    await page.locator("#partialResults", { hasText: "信義區" }).waitFor();
    await page.click("#partialRetry");
    await page.fill("#q", "松仁路");
    assert.equal(await rows.count(), 0, "a stale result should not remain clickable during a pending search");
    release();
    await page.locator('.stop-item[data-city="信義區"]').waitFor();
    assert.equal(await rows.count(), 1);
    assert.equal(await page.evaluate(() => document.activeElement.id), "q", "stale retry must not steal focus");

    await page.fill("#q:enabled", "台北市大安區龍圖里復興南路二段一〇號");
    await page.locator('.stop-item[data-city="信義區"]').waitFor({ state: "detached" });
    assert.equal(await rows.getAttribute("data-addr"), "臺北市大安區復興南路2段10號");
    await page.selectOption("#city", "大安區");
    await page.fill("#q:enabled", "復興南路二段999號");
    await page.locator("#searchRoadBtn").waitFor();
    assert.equal(await rows.count(), 0);
    await page.click("#searchRoadBtn");
    assert.equal(await page.inputValue("#q"), "復興南路二段");
    assert.equal(await page.inputValue("#city"), "大安區");
    assert.equal(await rows.getAttribute("data-addr"), "臺北市大安區復興南路2段10號");

    // Some cities send bare streets, others include the district or the whole address.
    const stops = ["三樹路108號", "三樹路8號", "三樹路1108號", "三峽區三樹路105巷", "新北市三峽區三樹路12號"]
      .map(address => [address, "三峽區", "18:24", 121.37, 24.93, "0110111", "0110111", "0110111", "K路線 晚上1", null, "龍埔里"]);
    const body = JSON.stringify({ stops, updated: "2026-12-01" });
    const status = { ok: true, checked: new Date(now), expires: new Date(now + 86400000),
      count: stops.length, version: createHash("sha256").update(body).digest("hex") };
    await page.route("**/data/tw/new-taipei.status.json*", route => route.fulfill({ json: status }));
    await page.route("**/data/tw/new-taipei.json*", route => route.fulfill({ contentType: "application/json", body }));

    for (const district of [false, true]) {
      await page.goto("http://localhost/new-taipei/" + (district ? "三峽區/" : ""));
      const input = page.locator(district ? "#areaQuery" : "#q:enabled");
      if (district) await page.locator("#areaResults a").first().waitFor();
      for (const [query, expected] of [
        ["新北市三峽區三樹路108號", "三樹路108號"],
        ["三峽區三樹路１０８號", "三樹路108號"],
        ["新北市三峽區龍埔里三樹路一零八號", "三樹路108號"],
        ["龍埔里 108號 Ｋ路線 晚上１", "三樹路108號"],
        ["三樹路 8號", "三樹路8號"],
        ["新北市三峽區三樹路一百零五巷", "三峽區三樹路105巷"],
        ["三峽區三樹路一二號", "新北市三峽區三樹路12號"],
        ["新北市板橋區三樹路108號", null]
      ]) {
        await input.fill(query);
        if (!district) await page.waitForFunction(() => !document.getElementById("status").textContent.includes("正在"));
        const addresses = district ? await page.locator("#areaResults a b").allTextContents()
          : await rows.evaluateAll(items => items.map(item => item.dataset.addr));
        assert.deepEqual(addresses, expected ? [expected] : [], page.url() + " " + query);
      }
    }
    assert.deepEqual(errors, []);
    console.log("PASS: pasted addresses, village and route keywords, full-width and Chinese house numbers");
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

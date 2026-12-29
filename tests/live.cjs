const assert = require("node:assert/strict");
const { join } = require("node:path");
const { chromium } = require("playwright");

// No network access is required. Simulate each official response format and real Leaflet interactions.
const hosts = {
  taichung: "newdatacenter.taichung.gov.tw", tainan: "soa.tainan.gov.tw", kaohsiung: "openapi.kcg.gov.tw"
};
const fixtures = {
  taichung: { car: "KED-1385", lineid: "24908", time: "20261215T122950", location: "龍井區清潔隊回收廠", X: "120.540573", Y: "24.192553" },
  tainan: { car: "KEV-8063", linid: "1066014840", time: "2026-12-15 12:29:50", location: "北區、安南區清潔隊", x: "120.159048", y: "23.041197" },
  kaohsiung: { car: "KEM-3620", linid: "1066015456", time: "2026-12-15T12:29:50", location: "苓雅區中山高速公路", x: "120.33615", y: "22.62321" }
};

async function main() {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, serviceWorkers: "block",
      timezoneId: "America/Los_Angeles", reducedMotion: "reduce"
    });
    page.setDefaultTimeout(5000);
    await page.clock.install({ time: new Date("2026-12-15T04:29:59Z") });
    await page.clock.pauseAt(new Date("2026-12-15T04:30:00Z"));
    const errors = [], requests = [];
    let response, tiles = 0;
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.hostname === "localhost") {
        if (url.pathname.includes("/assets/")) return route.fulfill({ path: join(__dirname, "..", url.pathname.slice(6)) });
        return route.fulfill({ contentType: "text/html", body: [
          '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
          '<base href="../"><link rel="stylesheet" href="assets/page.css"><link rel="stylesheet" href="assets/live.css">',
          '<button id="liveBtn" type="button" data-city="' + url.pathname.split("/")[2] + '">車輛即時位置</button>',
          '<div id="detail"><button data-live-plate="KED-1385">KED-1385 查位置</button></div>',
          '<script src="assets/live.js" defer></script>'
        ].join("") });
      }
      if (url.hostname === "tile.openstreetmap.org") {
        tiles++;
        return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>' });
      }
      if (!Object.values(hosts).includes(url.hostname)) return route.abort();
      requests.push(url.hostname);
      return route.fulfill({ headers: { "Access-Control-Allow-Origin": "*" }, ...response });
    });
    const open = async city => {
      const before = [requests.length, tiles];
      await page.goto("http://localhost/site/" + city + "/");
      assert.deepEqual([requests.length, tiles], before, "no location or map requests before a click");
      await page.click("#liveBtn");
    };
    const status = pattern => page.locator("#liveStatus").filter({ hasText: pattern }).waitFor();
    const rows = page.locator("#liveList button:visible");
    const pins = page.locator("#liveMap .fleet-truck");
    const fit = async () => assert(await page.locator(".live-dialog").evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth && el.scrollWidth <= el.clientWidth;
    }));

    const similar = { ...fixtures.taichung, car: "KED-13850" };
    response = { json: [fixtures.taichung, similar] };
    await page.goto("http://localhost/site/taichung/");
    const plate = page.locator("[data-live-plate]");
    await plate.click();
    await status(/1 輛車/);
    assert.equal(await page.inputValue("#liveSearch"), "KED-1385");
    assert.equal(await rows.count(), 1);
    response = { json: [similar] };
    await page.click("#liveRefresh");
    await status(/這個車號最近沒有回報/);
    assert.equal(await rows.count(), 0);
    await page.fill("#liveSearch", "");
    await status(/1 輛車/);
    assert.match(await rows.first().innerText(), /KED-13850/);
    await page.click("#liveClose");
    await page.clock.runFor(50);
    assert(await plate.evaluate(el => el === document.activeElement));
    // Kaohsiung can report the same car using two plate formats, and stale
    // reports for that car must not be replaced by a similar plate or route.
    const kh = fixtures.kaohsiung;
    const other = { ...kh, car: "KED-13850", linid: "KED-1385" };
    response = { json: { data: [other,
      { ...kh, car: "KED1385", time: "2026-12-15T12:29:20" },
      { ...kh, car: "KED-1385" }] } };
    await page.goto("http://localhost/site/kaohsiung/");
    await plate.click();
    await status(/1 輛車.*12:29:50/);
    await pins.first().waitFor();
    assert.equal(await pins.count(), 1);
    assert.equal(await rows.count(), 1);
    await fit();
    response = { json: { data: [other, { ...kh, car: "KED-1385", time: "2026-12-15T12:25:00" }] } };
    await page.click("#liveRefresh");
    await status(/這個車號最近沒有回報/);
    assert.equal(await pins.count(), 0);
    assert.equal(await rows.count(), 0);
    await page.click("#liveClose");
    await page.clock.runFor(50);
    assert(await plate.evaluate(el => el === document.activeElement));
    for (const [city, row] of Object.entries(fixtures)) {
      const raw = [row, { ...row, time: "2026-12-15 12:28:40" },
        { ...row, car: "STALE", time: "20261215T120000" }, { ...row, car: "FUTURE", time: "20261215T130000" },
        { ...row, car: "BAD", X: "222" }, { ...row, car: "INVALID", time: "n/a" }];
      response = { json: city === "taichung" ? raw : { data: raw } };
      await open(city);
      await status(/1 輛車.*12:29:50/);
      assert.equal(requests.at(-1), hosts[city]);
      await pins.first().waitFor();
      assert.equal(await rows.count(), 1);
      assert.equal(await pins.count(), 1);
      await fit();
      await page.fill("#liveSearch", "錯誤路線");
      await status(/找不到/);
      assert.equal(await rows.count(), 0);
      await page.fill("#liveSearch", row.linid || row.lineid);
      await rows.first().click();
      assert.equal(await rows.getAttribute("aria-pressed"), "true");
      assert.match(await page.locator(".leaflet-tooltip").innerText(), new RegExp(row.car));
      await page.keyboard.press("Escape");
      await page.clock.runFor(50);
      assert(await page.locator("#liveBtn").evaluate(el => el === document.activeElement));
      assert.equal(await page.locator(".live-dialog").count(), 0);
    }
    response = { json: { data: [] } };
    await open("kaohsiung");
    await status(/沒有提供/);
    response = { json: { data: [{ ...fixtures.kaohsiung, time: "2026-12-15T12:25:00" }] } };
    await page.click("#liveRefresh");
    await status(/2026-12-15 12:25.*過期/);
    assert.equal(await pins.count(), 0);
    response = { status: 503 };
    await page.click("#liveRefresh");
    await status(/無法取得/);
    response = { json: { data: [{ ...fixtures.kaohsiung, time: "2026-12-15T12:25:02", location: "<em>原文</em>" }] } };
    await page.click("#liveRefresh");
    await pins.first().waitFor();
    assert.equal(await page.locator("#liveList em").count(), 0);
    const loaded = requests.length;
    await page.clock.fastForward(3000);
    await status(/過期/);
    assert.equal(await rows.count(), 0);
    assert.equal(await pins.count(), 0);
    assert.equal(requests.length, loaded, "expiry should not trigger an unsolicited API request");
    await page.click("#liveClose");
    response = { json: [fixtures.taichung] };
    await open("taichung");
    await pins.first().waitFor();
    assert(!(await page.isChecked("#liveWatch")), "polling is opt-in");
    await rows.first().click();
    await page.check("#liveWatch");
    response = { json: [{ ...fixtures.taichung, time: "20261215T123100", X: "120.541" }] };
    await page.clock.fastForward(60010);
    await status(/12:31:00/);
    assert.equal(requests.length, loaded + 2);
    assert.equal(await rows.getAttribute("aria-pressed"), "true");
    assert.match(await page.locator(".leaflet-tooltip").innerText(), /12:31:00/);
    await page.click("#liveClose");
    await page.clock.fastForward(65000);
    assert.equal(requests.length, loaded + 2, "closing the map stops updates");
    assert.deepEqual(errors, []);
    console.log("PASS: opt-in vehicle GPS, exact plates, three response formats, Taipei time, expiry, filters and map");
  } finally {
    await browser.close();
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });

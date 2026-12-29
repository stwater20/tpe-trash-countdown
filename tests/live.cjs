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
      if (url.pathname === "/api/ntpc-gps") {
        assert.equal(url.href, "http://localhost/api/ntpc-gps", "route and stop stay on device");
        assert(!route.request().headers().referer);
        requests.push("ntpc");
        return route.fulfill(response);
      }
      if (url.hostname === "localhost") {
        if (url.pathname.includes("/assets/")) return route.fulfill({ path: join(__dirname, "..", url.pathname.slice(6)) });
        return route.fulfill({ contentType: "text/html", body: [
          '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
          '<base href="../"><link rel="stylesheet" href="assets/page.css"><link rel="stylesheet" href="assets/live.css">',
          '<button id="liveBtn" type="button" data-city="' + url.pathname.split("/")[2] + '">車輛即時位置</button>',
          '<div id="detail"><button data-live-plate="KED-1385">KED-1385 查位置</button>',
          '<button data-live-line="227004" data-live-area="雙溪區" data-live-stop="魚行里站" ',
          'data-live-at="12:45" data-live-lat="25.0278" data-live-lon="121.8803">查這條路線的車</button></div>',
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

    await page.clock.setSystemTime(new Date("2026-12-15T04:40:00Z"));
    const truck = {
      lineid: "227004", cityname: "雙溪區", car: "KEU-5212", time: "2026-12-15T12:39:48",
      location: "雙溪區魚行里", longitude: 121.8803, latitude: 25.0268
    };
    const another = { ...truck, car: "KEU-5213", longitude: 121.89 };
    const unrelated = [
      { ...truck, car: "WRONG-AREA", cityname: "三峽區" },
      { ...truck, car: "WRONG-LINE", lineid: "227005", location: "227004" }
    ];
    const ntpc = (data, overrides = {}) => ({
      json: { ok: true, checked: "2026-12-15T12:39:57+08:00", data, ...overrides }
    });
    response = ntpc([truck, another, ...unrelated, { ...truck, car: "SHORT", lineid: "2270" },
      { ...truck, car: "INVALID", latitude: 0 }, { ...truck, car: "FUTURE", time: "2026-12-15T12:40:10" },
      { ...truck, car: "OLD", time: "2026-12-15T12:35:00" }]);
    const before = requests.length;
    await page.goto("http://localhost/site/new-taipei/");
    const line = page.locator("[data-live-line]");
    const stop = page.locator("#liveMap .fleet-stop");
    const checkAlignment = async () => {
      const rect = id => page.locator(id).boundingBox();
      const [scope, update, close, icon, field] = await Promise.all(
        ["#liveScope", "#liveRefresh", "#liveClose", "#liveClose svg", "#liveSearch"].map(rect));
      assert(scope.height >= 44 && update.height === scope.height);
      assert(Math.abs(scope.y - update.y) < 1 && (!field || Math.abs(field.y - update.y) < 1));
      assert(Math.abs(close.x + close.width / 2 - icon.x - icon.width / 2) < 1);
      assert(Math.abs(close.y + close.height / 2 - icon.y - icon.height / 2) < 1);
      await fit();
    };
    const checkStop = async () => {
      await stop.waitFor();
      assert.equal(await stop.count(), 1);
      assert.match(await page.innerText("#liveLine"), /魚行里站/);
      assert.match(await page.innerText("#liveLine"), /表定\s*12:45/);
      assert.match(await rows.first().innerText(), /直線約 110 公尺/);
    };
    const checkEmpty = async () => {
      assert.equal(await rows.count(), 0);
      assert.equal(await pins.count(), 0);
      assert.equal(await stop.count(), 0);
      assert(await page.isHidden("#liveMap"));
      assert.match(await page.innerText(".live-dialog"), /沒有回報不代表停收/);
      assert(await page.isVisible("#liveBack"));
    };
    assert.equal(requests.length, before);
    await line.click();
    await status(/2 輛車.*12:39:48/);
    assert.equal(requests.length, before + 1);
    assert.deepEqual(await rows.locator("strong").allTextContents(), [truck.car, another.car]);
    assert.match(await page.innerText("#liveHint"), /可能延遲.*5 分鐘.*隱藏/);
    assert.match(await page.innerText("#liveLine"), /雙溪區.*227004/);
    await checkStop();
    assert.match(await rows.first().innerText(), /1 分鐘內/);
    assert(!(await page.isChecked("#liveWatch")));
    await checkAlignment();
    await page.click("#liveScope");
    await status(/4 輛車/);
    assert.equal(await stop.count(), 0);
    assert(await page.isHidden("#liveLine"));
    assert.doesNotMatch(await page.innerText("#liveList"), /直線約/);
    await checkAlignment();
    await page.click("#liveScope");
    await status(/2 輛車/);
    await checkStop();
    assert.equal(requests.length, before + 1, "switching scope is local");
    response = ntpc(unrelated);
    await page.click("#liveRefresh");
    await status(/這條路線.*沒有車輛回報/);
    await checkEmpty();
    assert.equal(new URL(await page.getAttribute(".live-links a:last-child", "href")).hostname, "crd-rubbish.epd.ntpc.gov.tw");
    await fit();
    await page.click("#liveBack");
    await page.clock.runFor(50);
    assert.equal(await page.locator(".live-dialog").count(), 0);
    assert(await line.evaluate(el => el === document.activeElement));

    // A fresh report far outside the previous view must still be visible alongside the stop.
    response = ntpc([truck]);
    await line.click();
    await status(/1 輛車/);
    await checkStop();
    await pins.waitFor();
    const checkTruck = async () => assert(await pins.evaluate(el => {
      const style = getComputedStyle(el);
      return el.offsetWidth >= 44 && el.offsetHeight >= 44 && style.padding === "0px" &&
        style.borderWidth === "0px" && style.boxShadow === "none" && style.backgroundColor === "rgba(0, 0, 0, 0)";
    }), "truck markers keep a finger-sized target without a frame or background");
    await checkTruck();
    response = ntpc([{ ...truck, time: "2026-12-15T12:39:55", longitude: 121.96 }]);
    await page.click("#liveRefresh");
    await status(/12:39:55/);
    for (const marker of [pins, stop]) {
      await marker.waitFor();
      assert(await marker.evaluate(el => {
        const map = el.closest("#liveMap").getBoundingClientRect();
        const rect = el.getBoundingClientRect();
        const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
        return x >= map.left && x <= map.right && y >= map.top && y <= map.bottom;
      }), "both truck and stop belong in the refreshed map viewport");
    }
    await pins.click();
    await page.locator('.fleet-truck[aria-pressed="true"]').waitFor();
    await checkTruck();
    for (const [sample, text] of [
      [ntpc([]), /沒有提供/],
      [ntpc([], { lastReport: "2026-12-15T12:30:00" }), /12:30:00.*過期/],
      [ntpc([truck], { checked: "2026-12-15T04:35:00Z" }), /整批回報已過期/],
      [ntpc([truck], { checked: "2026-12-15T04:40:10Z" }), /無法取得/],
      [ntpc([truck], { ok: false }), /無法取得/],
      [{ status: 503 }, /無法取得/]
    ]) {
      response = sample;
      const received = page.waitForResponse("http://localhost/api/ntpc-gps");
      await page.click("#liveRefresh");
      await received;
      await status(text);
      await checkEmpty();
    }
    response = ntpc([truck], { checked: "2026-12-15T04:35:02Z" });
    await page.click("#liveRefresh");
    await status(/1 輛車/);
    await page.clock.fastForward(3000);
    await status(/回報已過期/);
    assert.equal(await rows.count(), 0, "expired snapshot must remove even a fresh report");
    await checkEmpty();
    response = ntpc([truck]);
    await page.click("#liveRefresh");
    await status(/1 輛車/);
    const manual = requests.length;
    await page.clock.fastForward(181000);
    assert.equal(requests.length, manual, "no default polling");
    assert.match(await rows.first().innerText(), /3 分鐘前/);
    await page.clock.setSystemTime(new Date("2026-12-15T04:44:49Z"));
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await status(/回報已過期/);
    await checkEmpty();
    assert.equal(requests.length, manual);
    response = ntpc([{ ...truck, time: "2026-12-15T12:47:40" }], { checked: "2026-12-15T04:47:48Z" });
    await page.check("#liveWatch");
    await page.clock.fastForward(179000);
    assert.equal(requests.length, manual);
    await page.clock.fastForward(1100);
    await status(/1 輛車.*12:47:40/);
    await page.click("#liveClose");
    await page.clock.runFor(50);
    assert(await line.evaluate(el => el === document.activeElement));
    await page.clock.fastForward(181000);
    assert.equal(requests.length, manual + 1);
    await page.click("#liveBtn");
    await status(/1 輛車/);
    assert(!(await page.isChecked("#liveWatch")), "closing forgets the polling setting");
    assert(!(await page.isVisible("#liveScope")));
    await page.click("#liveClose");
    await page.clock.runFor(50);
    // A device running two minutes slow must not extend the lifetime of a cached report.
    await page.clock.setSystemTime(new Date("2026-12-15T04:50:00Z"));
    response = { ...ntpc([{ ...truck, time: "2026-12-15T12:47:02" }], { checked: "2026-12-15T04:51:15Z" }),
      headers: { Date: "Tue, 15 Dec 2026 04:52:00 GMT" } };
    await line.click();
    await status(/1 輛車/);
    assert.match(await rows.first().innerText(), /4 分鐘前/);
    await page.clock.fastForward(2100);
    await status(/過期/);
    await checkEmpty();
    await page.click("#liveClose");
    assert.deepEqual(errors, []);
    console.log("PASS: opt-in GPS, exact plates and New Taipei routes, batch and report expiry, filters and map");
  } finally {
    await browser.close();
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });

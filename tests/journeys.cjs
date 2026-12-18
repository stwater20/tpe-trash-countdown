const assert = require("node:assert/strict");
const { join } = require("node:path");
const { chromium } = require("playwright");
const { serveTaipeiStatus } = require("./health.cjs");

async function main() {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 720 }, serviceWorkers: "block", timezoneId: "America/Los_Angeles"
    });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const go = path => page.goto("http://localhost/" + path);
    const fits = async () => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), page.url());
    await page.route("http://localhost/**", route => {
      const url = new URL(route.request().url());
      const file = decodeURIComponent(url.pathname).replace(/\/$/, "/index.html");
      const headers = url.searchParams.has("blocked") ? { "Permissions-Policy": "geolocation=()" } : {};
      return route.fulfill({ path: join(__dirname, "..", file), headers });
    });
    await serveTaipeiStatus(page);
    let tiles = 0;
    await page.route("https://vector.openstreetmap.org/**", route => route.abort());
    await page.route("https://tile.openstreetmap.org/**", route => {
      tiles++;
      return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>' });
    });
    await page.route("https://ntpc-trash-countdown.sectools.tw/**", route => route.abort());
    await page.clock.setFixedTime(new Date("2026-12-01T11:31:00Z")); // Taipei Tuesday 19:31
    await go("大安區/");
    await page.fill("#filter", "復興南路一段 １３２號 誠安里");
    assert.equal(await page.locator(".stops tbody tr:visible").count(), 1);
    await page.locator(".roads a", { hasText: "復興南路" }).first().click();
    await page.fill("#filter", "復興南路二段10號");
    const row = page.locator(".stops tbody tr:visible").first();
    assert.match(await row.innerText(), /19:30[\s\S]*19:35/);
    await row.locator(".actions a").last().click();
    await page.locator("#stopMap .map-picked").waitFor();
    const toolbar = await page.locator(".stop-map-actions").boundingBox();
    const map = await page.locator(".stop-map-stage").boundingBox();
    assert(toolbar.y >= 0 && toolbar.y < map.y && map.y + map.height < 520);
    await fits();
    assert.match(await page.locator(".sname").innerText(), /復興南路2段10號/);
    assert.equal(await page.locator(".next-label").innerText(), "距表定離站");
    assert.match(await page.locator(".big").innerText(), /4 分/);
    await page.clock.setFixedTime(new Date("2026-12-01T11:35:00Z"));
    await page.waitForFunction(() => document.querySelector(".next-label").innerText === "距下次表定收運");
    assert.match(await page.locator(".today-box").innerText(), /週四/);
    assert.doesNotMatch(await page.locator(".today-box").innerText(), /還在路上/);

    const requests = tiles;
    await go("?blocked");
    await page.waitForFunction(() => !document.getElementById("q").disabled);
    assert.equal(tiles, requests, "no tiles until the map is opened");
    await page.click("#mapToggle");
    await page.getByRole("button", { name: "搜尋這一帶" }).click();
    await page.locator("#status", { hasText: "地圖中心附近的 20 個清運點" }).waitFor();
    assert.equal(await page.locator(".stop-item").count(), 20);
    await page.click(".map-collapse");
    assert.equal(await page.locator("#mapToggle").getAttribute("aria-expanded"), "false");
    assert.equal(await page.locator(".leaflet-container").count(), 0);
    await go("行人清潔箱/?blocked");
    await page.click("#binGeo");
    assert.match(await page.locator("#binStatus").innerText(), /安全設定/);

    await go("停收日曆/");
    await fits();
    assert.match(await page.locator("#selection").innerText(), /12\/1.*立體/);
    await page.locator("#dates button").nth(1).click();
    assert.match(await page.locator("#selection").innerText(), /停收.*12\/3/);
    await page.click("#next");
    assert.equal(await page.locator("#monthTitle").innerText(), "2027 年 1 月");
    await page.click("#resetMonth");
    assert.equal(await page.locator("#dates [aria-current=date]").count(), 1);
    await go("資源回收/");
    await page.fill("#item", "牛奶盒");
    assert.match(await page.locator("#answer").innerText(), /立體.*今天/);
    await page.fill("#item", "報紙");
    assert.match(await page.locator("#answer").innerText(), /平面.*12\/4/);
    await fits();
    await go("垃圾車提醒/");
    await fits();
    await page.selectOption("#lead", "15");
    await page.uncheck('#reminder input[value="f"]');
    await page.click("#reminder button");
    await page.locator("#q").waitFor();
    await page.selectOption("#city", "北投區");
    await page.fill("#q", "宏盛天母公園");
    await page.locator(".stop-item").first().click();
    assert.equal(await page.locator("#calLead").inputValue(), "15");
    assert.equal(await page.locator('.cal-opts input[data-type="f"]').isChecked(), false);
    assert.equal(await page.locator(".today-box .chip").count(), 1);
    assert.match(await page.locator(".today-box .chip").innerText(), /回收/);
    const link = new URL(await page.locator("a.gcal").first().getAttribute("href"));
    assert.equal(link.searchParams.get("recur"), "RRULE:FREQ=WEEKLY;BYDAY=TU,FR");

    // The weekday note is visible, but its unidentified collection items must never use city defaults.
    await page.fill("#q", "聖景路");
    const uncertainResult = page.locator(".stop-item", { hasText: "貴族山莊101號" });
    await uncertainResult.waitFor();
    assert.match(await uncertainResult.innerText(), /星期二\.星期五[\s\S]*收運項目待確認[\s\S]*17:30–17:33/);
    await page.click("#mapToggle");
    const uncertainPin = page.locator(".stop-map-stage").getByRole("button", { name: /貴族山莊101號.*收運項目待確認.*17:30–17:33/ });
    await uncertainPin.click();
    assert.match(await uncertainPin.innerText(), /待確認/);
    assert(await page.locator(".map-later").isHidden());
    await page.click(".map-details");
    const uncertainDetail = page.locator("#detail");
    assert.match(await uncertainDetail.locator(".sname").innerText(), /星期二\.星期五/);
    assert.match(await uncertainDetail.locator(".route").innerText(), /17:30–17:33/);
    assert.match(await uncertainDetail.locator(".today-box").innerText(), /收運項目待確認/);
    assert.equal(await uncertainDetail.locator(".countdown, .wtable, .cal-opts, .cal, .gcal, #alarmBtn").count(), 0);
    const official = uncertainDetail.getByRole("link", { name: /查看官方清運路線/ });
    assert.equal(await official.getAttribute("href"), "https://www.dep-trash-can.gov.taipei/tcr/");
    await uncertainDetail.locator("#saveStop").click();
    assert.match(await page.locator(".fav-item .fav-next").innerText(), /收運項目待確認/);
    await page.clock.setFixedTime(new Date("2026-12-03T09:25:00Z")); // Taipei Thursday 17:25
    assert.deepEqual(await page.evaluate(() => {
      const key = stopKey(selStop);
      localStorage.setItem("tpe-trash-alarm", JSON.stringify({ city: "北投區", stopKey: key }));
      checkAlarm();
      const alarm = JSON.parse(localStorage.getItem("tpe-trash-alarm"));
      localStorage.removeItem("tpe-trash-alarm");
      return [nextOccur(selStop, null), gcalLinks().length, alarm.firedFor ?? null];
    }), [null, 0, null]);

    await go("北投區/關渡里/");
    await page.fill("#filter", "貴族山莊101號");
    assert.match(await page.locator("#filterCount").innerText(), /收運項目待確認/);
    const uncertainRow = page.locator(".stops tbody tr", { hasText: "貴族山莊101號" });
    assert.equal(await uncertainRow.getAttribute("data-days"), "0000000 0000000 0000000");
    assert.match(await uncertainRow.innerText(), /收運項目待確認/);
    assert.equal(await uncertainRow.getByRole("link", { name: "查看表定", exact: true }).count(), 1);
    await go("");
    await page.waitForFunction(() => !document.getElementById("q").disabled);
    await page.selectOption("#city", "大安區");
    await page.fill("#q", "濟南路3段17~1號");
    await page.locator(".stop-item").first().click();
    await page.evaluate(() => localStorage.removeItem("tpe-trash"));
    await page.reload();
    assert.match(await page.locator(".sname").innerText(), /17~1號/);
    assert.deepEqual(errors, []);
    console.log("PASS: district → road → map, scheduled departures, blocked location, guides and reminders, recycling-only and shared links");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

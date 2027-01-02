const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { chromium } = require("playwright");
const { serveTaipeiStatus } = require("./health.cjs");

// The local fixtures use the distributed timetable bytes with a status timestamp
// matching the simulated Taipei service day. No live municipal requests.
module.exports = async function runSpring(check) {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true,
      timezoneId: "America/Los_Angeles", serviceWorkers: "block", reducedMotion: "reduce"
    });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const root = join(__dirname, "..");
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin !== "http://localhost") return route.abort();
      const path = decodeURIComponent(url.pathname).replace(/\/$/, "/index.html");
      return route.fulfill({ path: join(root, path) });
    });
    await serveTaipeiStatus(page);
    const raw = readFileSync(join(root, "data/tw/new-taipei.json"));
    const version = createHash("sha256").update(raw).digest("hex");
    const count = JSON.parse(raw).stops.length;
    await page.route("**/new-taipei.status.json*", route => {
      const t = Number(new URL(route.request().url()).searchParams.get("check")) * 60000;
      return route.fulfill({ json: { ok: true, version, count,
        checked: new Date(t).toISOString(), expires: new Date(t + 86400000).toISOString() } });
    });
    await page.route("https://ntpc-trash-countdown.sectools.tw/data/**", route => {
      const json = route.request().url().endsWith("index.json") ? { cities: [{ name: "板橋區" }] }
        : { stops: [["文化路", "江翠里", "19:30", 0, 0, "", "", "", "測試線"]] };
      return route.fulfill({ json, headers: { "Access-Control-Allow-Origin": "*" } });
    });
    const at = (day, time = "09:00") => page.clock.setFixedTime(
      new Date("2027-02-" + String(day).padStart(2, "0") + "T" + time + ":00+08:00"));
    const resume = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    const go = path => page.goto("http://localhost/" + path);
    const fits = async () => assert(await page.evaluate(() =>
      document.documentElement.scrollWidth <= innerWidth), page.url());

    await check({ page, at, resume, go, fits });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
};

const assert = require("node:assert/strict");
const runSpring = require("./spring-fixture.cjs");

runSpring(async ({ page, at, resume, go, fits }) => {
    await at(2);
    await go("");
    await page.waitForSelector("#q:enabled");
    await page.selectOption("#city", "大安區");
    await page.locator("button.stop-item").first().click();
    await page.waitForSelector(".countdown");
    const schedule = await page.evaluate(() => {
      const stop = ["測試", "", "18:00", 0, 0, "0110111", "0110111", "0110111", "", null];
      const late = stop.with(2, "24:11");
      function next(time, row = stop) {
        return nextOccur(row, 5, 0, new Date("2027-02-" + time + ":00Z")).toISOString().slice(8, 16);
      }
      return {
        regular: next("02T17:30"), after: next("02T18:01"), extra: next("04T17:00"),
        resume: next("09T17:50"), last: next("10T17:50"),
        lateExtra: next("05T00:05", late), lateTuesday: next("10T00:05", late),
        weekly: next("02T19:00", stop.with(5, "0001000")),
        ics: makeEvent(stop, TYPES[0], 10), lateIcs: makeEvent(late, TYPES[0], 10)
      };
    });
    const { ics, lateIcs, ...when } = schedule;
    assert.deepEqual(when, {
      regular: "02T18:00", after: "09T18:00", extra: "09T18:00",
      resume: "09T18:00", last: "11T18:00",
      lateExtra: "10T00:11", lateTuesday: "10T00:11", weekly: "17T18:00"
    });
    const excluded = text => [...text.matchAll(/EXDATE;TZID=Asia\/Taipei:202702(\d\dT\d{6})/g)].map(m => m[1]);
    assert.deepEqual(excluded(ics), ["04T180000", "05T180000", "06T180000", "08T180000"]);
    assert.deepEqual(excluded(lateIcs), ["05T001100", "06T001100", "07T001100", "09T001100"]);
    assert.match(await page.innerText(".calendar-holiday"), /手動調整/);
    await at(2, "23:58");
    await page.locator(".detail-holiday", { hasText: "春節期間" }).waitFor();
    await at(5);
    await resume();
    await page.locator(".detail-holiday", { hasText: "除夕" }).waitFor();
    assert.match(await page.innerText("#dayLead"), /春節加班/);
    await fits();
    // The weekly overview is only visible when no saved stop opens on startup.
    await page.evaluate(() => localStorage.clear());
    await at(6);
    await go("");
    assert.match(await page.innerText("#dayLead"), /春節停收/);
    assert.match(await page.innerText("#dayItems"), /2\/9 初四恢復/);
    assert.equal(await page.isVisible(".regular-days"), false);
    assert.equal(await page.locator(".spring-trim:visible").count() > 0, true);
    await fits();
    await at(11);
    await resume();
    assert.equal(await page.locator(".spring-trim:visible, .spring-link:visible").count(), 0);

    await at(5);
    let gps = 0;
    await page.route("**/api/ntpc-gps*", route => { gps++; return route.abort(); });
    await go("new-taipei/");
    await page.waitForSelector("#q:enabled");
    await page.selectOption("#city", "板橋區");
    await page.fill("#q", "文化路");
    await page.locator("button.stop-item").first().click();
    await page.locator(".detail-holiday", { hasText: "傍晚 6 點" }).waitFor();
    assert.match(await page.innerText(".today-box"), /2\/9/);
    assert.equal(gps, 0);
    await page.click(".line-link");
    await page.waitForSelector("#liveFallback");
    assert.equal(await page.isVisible("#liveScheduledTime"), false);
    assert.match(await page.innerText("#liveHint"), /除夕/);
    assert.equal(gps, 1);
    await page.click("#liveClose");
    await at(6);
    await go("new-taipei/");
    assert.match(await page.getAttribute(".spring-link", "href"), /#stations$/);

    let tiles = 0;
    await page.route("https://vector.openstreetmap.org/**", route => { tiles++; return route.abort(); });
    await page.route("https://tile.openstreetmap.org/**", route => {
      tiles++;
      return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>' });
    });
    await go("spring-2027/#new-taipei");
    assert.equal(await page.isVisible("#new-taipei"), true);
    assert.equal(await page.isVisible("#taipei"), false);
    assert.equal(await page.inputValue("#stationDate"), "6");
    const count = async n => assert.equal(await page.innerText("#stationCount"), n + " 處定點");
    await count(56);
    await page.click("#stationMore");
    assert.equal(await page.locator("#stationList li:visible").count(), 16);
    await page.selectOption("#stationArea", "板橋區");
    await count(3);
    await page.fill("#stationTime", "18:59");
    await count(3);
    await page.fill("#stationTime", "19:00");
    await count(0);
    assert.equal(await page.isVisible("#stationToggle"), false);
    await page.fill("#stationTime", "09:00");
    await page.fill("#stationSearch", "民生路二段３６號");
    await count(1);
    await fits();
    assert.equal(tiles, 0);
    await page.click("#stationToggle");
    await page.click(".station-pin button");
    assert.match(await page.innerText(".leaflet-popup"), /09:00–19:00/);
    assert(tiles > 0);
    await page.click('#springCities a[href="#taichung"]');
    assert.equal(await page.isVisible("#stationPanel"), false);
    assert.equal(await page.isVisible("#taichung"), true);
    await page.click(".top a[href='#stations']");
    await page.click("#stationReset");
    await page.locator("#stationCount", { hasText: "72 處" }).waitFor();
    await fits();
    await at(10);
    await resume();
    assert.equal(await page.isVisible("#stationFinder"), false);
    assert.equal(await page.isVisible("#stationArchive"), true);
    await at(12);
    await resume();
    assert.equal(await page.isVisible("#archiveNote"), true);
    await page.route("**/assets/spring.js*", route => route.abort());
    await go("");
    await page.waitForSelector("#scheduleWarning");
    assert.equal(await page.evaluate(() => taipei.useful()), false);
    console.log("PASS: holiday service days, late runs, calendar exclusions, GPS hints, opt-in station map and expiry");
}).catch(error => { console.error(error); process.exitCode = 1; });

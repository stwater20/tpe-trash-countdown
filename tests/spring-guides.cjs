const assert = require("node:assert/strict");
const runSpring = require("./spring-fixture.cjs");

runSpring(async ({ page, at, resume, go, fits }) => {
    await at(3);
    await go("停收日曆/");
    assert.match(await page.innerText("#selection"), /2\/3.*加班.*2\/4/);
    await page.locator("#dates button").nth(4).click();
    assert.match(await page.innerText("#selection"), /除夕.*2\/9/);
    assert.match(await page.locator("#dates button.rest").first().innerText(), /^6\s*停收/);
    await page.locator("#dates button").nth(8).click();
    assert.match(await page.innerText("#selection"), /立體.*2\/11/);
    await fits();

    await go("資源回收/");
    await page.fill("#item", "報紙");
    assert.match(await page.innerText("#answer"), /平面.*今天/);
    await at(6);
    await resume();
    assert.match(await page.innerText("#kindToday"), /停收/);
    assert.match(await page.innerText("#answer"), /2\/12/);
    await page.fill("#item", "牛奶盒");
    assert.match(await page.innerText("#answer"), /立體.*2\/9/);

    await at(3);
    await go("今天有垃圾車嗎/");
    await page.waitForSelector("#dayPlan");
    assert.match(await page.innerText("#serviceState"), /加班/);
    assert.doesNotMatch(await page.innerText("#today"), /停收|\d\d:\d\d/);
    await at(5);
    await resume();
    assert.match(await page.innerText("#today"), /除夕.*夜間/);
    assert.match(await page.innerText("#tomorrow"), /停收/);
    await at(6, "00:01");
    await resume();
    assert.match(await page.innerText("#serviceHours"), /2\/9/);
    assert(await page.isHidden("#overnight"), "no regular Friday run should spill into Saturday");
    assert.equal(await page.locator("tr.now").count(), 0);
    await at(9);
    await resume();
    assert.match(await page.innerText("#serviceState"), /表定收運/);
    assert.match(await page.innerText("#tomorrow"), /停收/);
    await fits();

    await at(5);
    await go("大安區/");
    await page.locator("#today", { hasText: "除夕" }).waitFor();
    assert.equal(await page.locator("#jumpNext:visible, .stops .next").count(), 0);
    assert.match(await page.innerText("#filterCount"), /加班/);
    await at(6);
    await resume();
    assert.match(await page.innerText("#today"), /停收.*2\/9/);
    assert.match(await page.innerText("#filterCount"), /停收/);
    await at(9);
    await resume();
    await page.waitForSelector("#jumpNext");

    await at(3);
    await go("new-taipei/板橋區/");
    await page.waitForSelector("#days button");
    assert.match(await page.innerText("#dayLead"), /加班/);
    for (const [weekday, state] of [[3, "加班"], [5, "提前"], [6, "停收"]]) {
      const tab = page.locator('#days button[value="' + weekday + '"]');
      await tab.click();
      assert.equal(await tab.locator("b").innerText(), state);
      assert.equal(await page.locator("#areaResults a").count(), 0);
      assert.match(await page.innerText("#dayLead"), new RegExp(state));
    }
    await page.locator('#days button[value="4"]').click();
    await page.waitForSelector("#areaResults a");
    await fits();

    await at(5);
    await go("");
    await page.waitForSelector("#q:enabled");
    await page.fill("#q", "板橋區文化路");
    await page.click("#ntpcBtn");
    await page.waitForSelector("#ntpcResults a");
    assert.match(await page.innerText("#ntpcHoliday"), /提前/);
    assert(await page.isHidden("#ntpcResults .ntpc-time"));
    await at(6);
    await resume();
    assert.match(await page.innerText("#ntpcHoliday"), /停收/);
    await at(9);
    await resume();
    assert(await page.isHidden("#ntpcHoliday"));
    assert.match(await page.innerText("#ntpcResults"), /19:30/);

    await at(5);
    for (const [locale, pattern] of [["en", /6 pm/], ["vi", /18 giờ/], ["id", /18.00/]]) {
      await go(locale + "/");
      await page.click("#ntpcBtn");
      assert.match(await page.innerText("#ntpcHoliday"), pattern);
      await fits();
    }

    await page.route("**/assets/spring.js*", route => route.abort());
    await go("今天有垃圾車嗎/");
    await page.waitForSelector("#unavailable");
    assert(await page.isHidden("#dayPlan"));
    await go("大安區/");
    await page.locator("#today", { hasText: "無法確認" }).waitFor();
    assert.equal(await page.locator("#jumpNext:visible, .stops .next").count(), 0);
    await go("停收日曆/");
    assert.match(await page.innerText("#month"), /無法確認/);
    await go("資源回收/");
    await page.fill("#item", "報紙");
    assert.match(await page.innerText("#answer"), /平面/);
    assert.doesNotMatch(await page.innerText("#answer"), /今天|回收日/);
    console.log("PASS: Lunar New Year calendar, recycling, today, Taipei and New Taipei district pages, quick search");
}).catch(error => { console.error(error); process.exitCode = 1; });

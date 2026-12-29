const assert = require("node:assert/strict");
const { join } = require("node:path");
const { chromium } = require("playwright");

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  try {
    const page = await browser.newPage({ serviceWorkers: "block" });
    const motions = [], errors = [], external = [];
    page.setDefaultTimeout(5000);
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/*", route => {
      const { origin, pathname } = new URL(route.request().url());
      if (origin !== "http://localhost") {
        external.push(origin);
        return route.abort();
      }
      if (pathname.endsWith("-motion.webp")) motions.push(pathname);
      const file = decodeURIComponent(pathname).replace(/\/$/, "/index.html");
      return route.fulfill({ path: join(__dirname, "..", file) });
    });
    const base = "https://tpe-trash-countdown.sectools.tw/stickers/";
    const store = "https://store.line.me/stickershop/product/39010232/zh-Hant";
    await page.goto("http://localhost/stickers/?q=private-query#home");
    assert.equal(await page.getAttribute(".tabs [aria-current]", "href"), "#home");
    for (const [id, samples] of [["family", ["taipei", "wait"]], ["drinks", ["taichung", "kaohsiung"]], ["home", ["new-taipei", "kinmen"]]]) {
      await page.click('.tabs a[href="#' + id + '"]');
      const scene = page.locator("#" + id);
      await scene.locator(".chat").waitFor();
      assert.equal(await page.locator(".chat:visible").count(), 1);
      assert.equal(await scene.locator(".shop").getAttribute("href"), store);
      const link = new URL(await scene.locator(".share").getAttribute("href"));
      assert.equal(link.origin + link.pathname, "https://social-plugins.line.me/lineit/share");
      assert.equal(link.searchParams.get("url"), base + "#" + id);
      assert(link.searchParams.get("text"));
      assert(!link.href.includes("private-query"));
      assert(await scene.locator(".actions a").evaluateAll(links =>
        links.every(a => a.relList.contains("noreferrer") && a.target === "_blank")));
      for (const width of [320, 390, 801, 1280]) {
        await page.setViewportSize({ width, height: 780 });
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert(await scene.locator("a, button").evaluateAll(buttons =>
          buttons.every(b => b.getBoundingClientRect().height >= 44)));
      }
      assert.deepEqual(motions, [], "previews are opt-in");
      await scene.locator(".play").click();
      await scene.locator("img").evaluateAll(images => Promise.all(images.map(img => img.decode())));
      assert.deepEqual(motions.splice(0).sort(), samples.map(s => "/assets/stickers/" + s + "-motion.webp").sort());
    }
    await page.goBack();
    await page.locator("#drinks .chat").waitFor();
    await page.goto("http://localhost/stickers/");
    await page.route("**/wait-motion.webp*", route => route.abort());
    const wait = page.locator("#family .sample").last();
    await wait.click();
    await page.locator("#family .notice:not(:empty)").waitFor();
    assert.match(await wait.locator("img").getAttribute("src"), /wait\.webp/);
    await page.unroute("**/wait-motion.webp*");
    await wait.click();
    await wait.locator("img").evaluate(img => img.decode());
    assert.equal(await page.locator("#family .notice").textContent(), "");
    assert.equal(await page.locator(".tabs [aria-current]").getAttribute("href"), "#family");
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log("PASS: sticker stories, private share links, store, animation opt-in, retry and layouts");
  } finally {
    await browser.close();
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });

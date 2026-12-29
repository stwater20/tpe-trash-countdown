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
    await page.waitForURL("http://localhost/stickers/home/");
    await page.click(".pager .all");
    assert.equal(new URL(page.url()).hash, "#episodes");
    const links = await page.locator(".episodes a").evaluateAll(nodes => nodes.map(el => ({
      id: el.dataset.story, href: el.href, samples: [...el.querySelectorAll("img")].map(img => new URL(img.src).pathname.split("/").pop().split(".")[0])
    })));
    assert.equal(links.length, 12);
    assert.equal(new Set(links.flatMap(link => link.samples)).size, 24);
    assert.equal(new Set(links.map(link => link.href)).size, 12);
    for (const [index, {id, href, samples}] of links.entries()) {
      await page.click('.episodes a[data-story="' + id + '"]');
      await page.waitForURL(href);
      const canonical = href.replace("http://localhost/stickers/", base);
      assert.equal(await page.getAttribute('link[rel="canonical"]', "href"), canonical);
      assert.equal(await page.getAttribute('meta[property="og:url"]', "content"), canonical);
      const image = await page.getAttribute('meta[property="og:image"]', "content");
      assert.equal(new URL(image).pathname, "/assets/postcards/stickers-" + id + ".png");
      const png = require("node:fs").readFileSync(join(__dirname, "..", new URL(image).pathname));
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
      assert.equal(await page.locator(".pager .next").evaluate(a => a.href), links[(index + 1) % links.length].href);
      assert.equal(await page.locator(".pager .prev").evaluate(a => a.href), links[(index + links.length - 1) % links.length].href);
      assert.equal(await page.getAttribute(".episodes [aria-current]", "data-story"), id);
      const scene = page.locator("#" + id);
      await scene.locator(".chat").waitFor();
      assert.equal(await page.locator(".chat:visible").count(), 1);
      assert.equal(await scene.locator(".shop").getAttribute("href"), store);
      const link = new URL(await scene.locator(".share").getAttribute("href"));
      assert.equal(link.origin + link.pathname, "https://social-plugins.line.me/lineit/share");
      assert.equal(link.searchParams.get("url"), canonical);
      assert(link.searchParams.get("text"));
      assert(!link.href.includes("private-query"));
      assert(await scene.locator(".actions a").evaluateAll(links =>
        links.every(a => a.relList.contains("noreferrer") && a.target === "_blank")));
      for (const width of [320, 390, 801, 1280]) {
        await page.setViewportSize({ width, height: 780 });
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id + " overflow " + width);
        assert(await page.locator(".pager").evaluate(el => el.offsetHeight <= 48), id + " pager wrapped " + width);
        assert(await scene.locator("a, button").evaluateAll(buttons =>
          buttons.every(b => b.getBoundingClientRect().height >= 44)));
      }
      assert.deepEqual(motions, [], "previews are opt-in");
      await scene.locator(".play").click();
      await scene.locator("img").evaluateAll(images => Promise.all(images.map(img => img.decode())));
      assert.deepEqual(motions.splice(0).sort(), samples.map(s => "/assets/stickers/" + s + "-motion.webp").sort());
    }
    await page.goBack();
    await page.locator("#goodbye .chat").waitFor();
    await page.click(".pager .next");
    await page.locator("#breakfast .chat").waitFor();
    await page.click(".pager .next");
    await page.locator("#family .chat").waitFor();
    await page.goto("http://localhost/stickers/#drinks");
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
    assert.equal(await page.locator(".episodes [aria-current]").getAttribute("data-story"), "family");
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log("PASS: sticker stories, private share links, store, animation opt-in, retry and layouts");
  } finally {
    await browser.close();
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });

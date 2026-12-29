import assert from "node:assert/strict";
import test from "node:test";
import worker from "../workers/ntpc-gps.mjs";

const endpoint = "https://example.test/api/ntpc-gps";
const source = "https://data.ntpc.gov.tw/api/datasets/28ab4122-60e1-4065-98e5-abccb69aaca6/csv/file";
const header = "\ufefflineid,car,time,location,longitude,latitude,cityid,cityname\r\n";
const row = '227004,ABC-1234,"2026/12/29 11:59:48","測試路, ""北站""",121.88,25.02,6502500,雙溪區\r\n';
const csv = (body, status = 200) => new Response(body, { status, headers: { "Content-Type": "text/csv; charset=utf-8" } });

function setup(t, reply) {
  let now = Date.parse("2026-12-29T12:04:47+08:00");
  t.mock.method(Date, "now", () => now);
  const upstream = t.mock.method(globalThis, "fetch", reply);
  const cache = new Map();
  const original = globalThis.caches;
  t.after(() => { if (original) globalThis.caches = original; else delete globalThis.caches; });
  globalThis.caches = { default: {
    async match(key) {
      const hit = cache.get(key);
      if (hit && hit.until > now) return hit.response.clone();
    },
    async put(key, response) {
      const seconds = Number(/max-age=(\d+)/.exec(response.headers.get("cache-control"))[1]);
      cache.set(key, { response, until: now + seconds * 1000 });
    }
  } };
  return {
    cache, upstream, advance: ms => { now += ms; },
    get: (suffix = "", options) => worker.fetch(new Request(endpoint + suffix, options)),
  };
}

test("New Taipei requests only the citywide feed and never forwards visitor details", async t => {
  const { get, upstream, cache } = setup(t, () => csv(header + row));
  assert.equal((await get("?stop=example")).status, 404);
  assert.equal((await get("/elsewhere")).status, 404);
  assert.equal((await get("", { method: "POST" })).status, 405);
  assert.equal(upstream.mock.callCount(), 0);
  const headers = { Cookie: "demo=1", Referer: "https://example.test/my-stop", "X-Visitor": "test" };
  const response = await get("", { headers });
  assert.equal(response.headers.get("cache-control"), "no-store");
  const [url, options] = upstream.mock.calls[0].arguments;
  assert.equal(url, source);
  assert.equal(options.redirect, "error");
  for (const name in headers) assert(!new Headers(options.headers).has(name));
  assert.equal(cache.size, 1);
  assert.deepEqual(await response.json(), {
    ok: true, checked: "2026-12-29T04:04:47.000Z", lastReport: "2026-12-29T11:59:48",
    data: [{ lineid: "227004", car: "ABC-1234", time: "2026-12-29T11:59:48",
      location: '測試路, "北站"', longitude: 121.88, latitude: 25.02, cityname: "雙溪區" }],
  });
});

test("vehicle positions expire after five minutes even on a fresh cache hit", async t => {
  const { get, advance, upstream } = setup(t, () => csv(header + row));
  const before = await (await get()).json();
  assert.equal(before.data.length, 1);
  advance(1000);
  assert.deepEqual(await (await get()).json(), { ...before, data: [] });
  assert.equal(upstream.mock.callCount(), 1);
  advance(179000);
  upstream.mock.mockImplementation(() => csv(header));
  assert.deepEqual(await (await get()).json(), {
    ok: true, checked: "2026-12-29T04:07:47.000Z", data: [], lastReport: null,
  });
  assert.equal(upstream.mock.callCount(), 2);
});

test("a feed containing only stale reports retains only the timestamp for the warning", async t => {
  const { get, cache, advance } = setup(t, () => csv(header + row));
  advance(1000);
  const snapshot = await (await get()).json();
  assert.deepEqual(snapshot, {
    ok: true, checked: "2026-12-29T04:04:48.000Z", data: [], lastReport: "2026-12-29T11:59:48",
  });
  assert.deepEqual(await cache.values().next().value.response.json(), snapshot);
});

test("incomplete route IDs, invalid districts, bad coordinates and impossible times are excluded", async t => {
  const invalid = [
    row.replace("227004", "22700"), row.replace("雙溪區", "雙溪"), row.replace("ABC-1234", ""),
    row.replace("121.88", "0"), row.replace("25.02", "NaN"),
    row.replace("11:59:48", "12:04:48"), row.replace("12/29", "02/30"),
  ];
  const { get } = setup(t, () => csv(header + invalid.join("") + row));
  const snapshot = await (await get()).json();
  assert.equal(snapshot.data.length, 1);
  assert.equal(snapshot.lastReport, "2026-12-29T11:59:48");
});

test("a broken or rejected upstream response never supplies or caches coordinates", async t => {
  const { get, upstream, cache } = setup(t, () => {});
  for (const reply of [
    () => csv(header + row, 503), () => new Response("Request Rejected"),
    () => csv(""), () => csv(header.replace("lineid", "car") + row),
    () => csv(header + row + '227004,"truncated'), () => csv(header + row + "227004"),
    () => csv(header + row.replace("25.02", "0")), () => { throw Error("offline"); },
  ]) {
    upstream.mock.mockImplementation(reply);
    const response = await get();
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { ok: false, data: [] });
    assert.equal(cache.size, 0);
  }
});

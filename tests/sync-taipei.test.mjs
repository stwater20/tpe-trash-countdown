import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { syncTaipei } from "../scripts/sync-taipei.mjs";

const DISTRICTS = ["中正區", "大同區", "中山區", "松山區", "大安區", "萬華區",
  "信義區", "士林區", "北投區", "內湖區", "南港區", "文山區"];
const CHECKED = new Date("2026-12-15T04:00:00Z");
const NOW = () => CHECKED;
const file = (root, name) => join(root, "data", `${name}.json`);
const get = async (root, name) => JSON.parse(await readFile(file(root, name)));
const save = (root, name, value) => writeFile(file(root, name), JSON.stringify(value));

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "test-taipei-sync-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "data"));
  return root;
}

async function snapshot(root) {
  await save(root, "index", { updated: "2026/12/3", total: 3000,
    cities: DISTRICTS.map(name => ({ name, n: 250 })) });
  for (const district of DISTRICTS) {
    await save(root, district, { stops: Array.from({ length: 250 }, (_, index) => [
      `測試街${index + 1}號`, "測試里", "17:00", 121.51, 25.04, "0110111", "0100000",
      "0010110", "測試路線", "17:05",
    ]) });
  }
}

test("a successful unchanged sync refreshes health without rewriting the existing Taipei files", async t => {
  const root = await fixture(t);
  await snapshot(root);
  const indexBefore = await stat(file(root, "index"), { bigint: true });
  const districtBefore = await stat(file(root, "北投區"), { bigint: true });
  await save(root, "index.status", { ok: false, checked: "2026-12-14T04:00:00Z" });

  assert.deepEqual(await syncTaipei(root, { importer: async candidate => {
    assert.deepEqual(await get(candidate, "index"), await get(root, "index"));
  }, now: NOW }), []);

  const files = {};
  for (const name of ["index", ...DISTRICTS]) {
    files[name] = createHash("sha256").update(await readFile(file(root, name))).digest("hex");
  }
  assert.deepEqual(await get(root, "index.status"), {
    ok: true, checked: CHECKED.toISOString(), expires: "2026-12-24T04:00:00.000Z", files,
  });
  assert.equal((await stat(file(root, "index"), { bigint: true })).mtimeNs, indexBefore.mtimeNs);
  assert.equal((await stat(file(root, "北投區"), { bigint: true })).mtimeNs, districtBefore.mtimeNs);
});

test("a verified timetable change publishes matching bytes and hash only for the changed district", async t => {
  const root = await fixture(t);
  await snapshot(root);
  const indexBefore = await readFile(file(root, "index"));
  const previousDistrict = await readFile(file(root, "中山區"));

  assert.deepEqual(await syncTaipei(root, { importer: async candidate => {
    const schedule = await get(candidate, "中山區");
    schedule.stops[0][2] = "16:57";
    await save(candidate, "中山區", schedule);
  }, now: NOW }), ["中山區"]);

  assert.deepEqual(await readFile(file(root, "index")), indexBefore);
  assert.notDeepEqual(await readFile(file(root, "中山區")), previousDistrict);
  assert.equal((await get(root, "中山區")).stops[0][2], "16:57");
  assert.equal((await get(root, "index.status")).files["中山區"],
    createHash("sha256").update(await readFile(file(root, "中山區"))).digest("hex"));
});

test("failed, missing and invalid upstream candidates leave the last good Taipei timetable untouched", async t => {
  const root = await fixture(t);
  await snapshot(root);
  const before = await Promise.all(["index", ...DISTRICTS].map(name => readFile(file(root, name))));
  const failures = [
    ["upstream failed after writing", async candidate => {
      await save(candidate, "中山區", { stops: [] });
      throw new Error("mock upstream timeout");
    }, /timeout/],
    ["missing district file", candidate => rm(file(candidate, "中山區")), /Incomplete Taipei/],
    ["district count mismatch", candidate => save(candidate, "中山區", { stops: [] }), /Incomplete district/],
    ["impossible import date", async candidate => {
      const index = await get(candidate, "index");
      index.updated = "2026/11/31";
      await save(candidate, "index", index);
    }, /Invalid Taipei schedule index/],
    ["out-of-bounds latitude", async candidate => {
      const district = await get(candidate, "南港區");
      district.stops[0][4] = 0;
      await save(candidate, "南港區", district);
    }, /Invalid stop in 南港區/],
    ["invalid collection flags", async candidate => {
      const district = await get(candidate, "中山區");
      district.stops[0][5] = "0112111";
      await save(candidate, "中山區", district);
    }, /Invalid stop in 中山區/],
    ["one district drops despite the total being stable", async candidate => {
      const index = await get(candidate, "index");
      const first = await get(candidate, "中正區");
      const second = await get(candidate, "大同區");
      second.stops.push(...first.stops.splice(200));
      index.cities[0].n = 200;
      index.cities[1].n = 300;
      await save(candidate, "index", index);
      await save(candidate, "中正區", first);
      await save(candidate, "大同區", second);
    }, /Schedule dropped/],
  ];
  for (const [label, importer, expected] of failures) {
    await t.test(label, async () => {
      await save(root, "index.status", { ok: true, expires: "2026-12-20T04:00:00Z" });
      await assert.rejects(syncTaipei(root, { importer, now: NOW }), expected);
      const after = await Promise.all(["index", ...DISTRICTS].map(name => readFile(file(root, name))));
      assert.deepEqual(after, before);
      assert.deepEqual(await get(root, "index.status"), { ok: false, checked: CHECKED.toISOString() });
    });
  }
});

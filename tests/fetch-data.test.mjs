import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { stopCoordinates, stopServiceFlags, stopTimes } from "../scripts/fetch-data.mjs";

test("normalize a single trailing comma in decimal coordinates without accepting partial values", () => {
  const point = { _id: 3651, 行政區: "南港區", 經度: "121.6160628", 緯度: " 25.036617734018307," };
  assert.deepEqual(stopCoordinates(point), [121.6160628, 25.036617734018307]);
  assert.deepEqual(stopCoordinates({ 經度: 121.5, 緯度: "25.05" }), [121.5, 25.05]);
  assert.deepEqual(stopCoordinates({}), [0, 0]);
  for (const raw of ["25.03,,", "25,03", "25.03,121.6", "25.03x", "NaN", ["25.03"]]) {
    assert.throws(() => stopCoordinates({ ...point, 緯度: raw }), /Invalid 緯度 in record 3651/);
  }
});

test("set weekdays only from explicit collection rules", () => {
  for (const [note, flags] of [
    ["週一、週四收運", "0100100"],
    ["每星期一、四收運", "0100100"],
    ["週二、週六收運", "0010001"],
    ["週二、週五無收運", "0100101"],
    ["週一、週四、週六收運，採沿途沿線播放音樂方式收運", "0100101"],
  ]) {
    assert.deepEqual(stopServiceFlags(`清運點（${note}）`), [flags, flags, flags]);
  }
});

test("preserve the scope of material-specific collection notes", () => {
  assert.deepEqual(stopServiceFlags("清運點(每週二,五回收車)"), ["0000000", "0010010", "0000000"]);
  assert.deepEqual(stopServiceFlags("清運點(由回收車收運)"), ["0000000", "0110111", "0000000"]);
  assert.deepEqual(stopServiceFlags("清運點(廚餘車不停)"), ["0110111", "0110111", "0000000"]);
  assert.deepEqual(stopServiceFlags("清運點(垃圾車)"), ["0110111", "0000000", "0000000"]);
});

test("log ambiguous weekday notes and retain the city defaults", () => {
  const messages = [];
  const spot = "聖景路,貴族山莊101號(星期二.星期五)";
  assert.deepEqual(stopServiceFlags(spot, message => messages.push(message)), ["0110111", "0110111", "0110111"]);
  assert.match(messages[0], /星期二\.星期五/);
});

test("preserve official midnight times and drop unusable departures", () => {
  const times = (arrive, leave) => stopTimes({ "抵達時間": arrive, "離開時間": leave });
  assert.deepEqual(times("2350", "2410"), ["23:50", "24:10"]);
  assert.deepEqual(times("2411", "24:13"), ["24:11", "24:13"]);
  assert.deepEqual(times("1530", "1530"), ["15:30", "15:30"]);
  assert.deepEqual(times("1530", undefined), ["15:30", null]);
  assert.deepEqual(times("1530", "1461"), ["15:30", null]);
  assert.deepEqual(times("1530", "1529"), ["15:30", null]);
  assert.throws(() => times("2599", "2600"), /Invalid arrival time/);
});

test("a weekly sync keeps the existing snapshot if the payload is unchanged or incomplete", t => {
  const dir = mkdtempSync(join(tmpdir(), "tpe-fetch-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dataDir = join(dir, "data");
  const bins = join(dataDir, "bins.json");
  const index = join(dataDir, "index.json");
  const district = join(dataDir, "北投區.json");
  mkdirSync(dataDir);
  writeFileSync(bins, '{"unchanged":true}');

  // Replace only this subprocess's network fetch so the CLI, schema and writes all run offline.
  const mockFetch = `
    const districts = ["中正區", "大同區", "中山區", "松山區", "大安區", "萬華區",
      "信義區", "士林區", "北投區", "內湖區", "南港區", "文山區"];
    globalThis.fetch = async url => {
      const { searchParams } = new URL(url);
      const offset = Number(searchParams.get("offset"));
      const results = Array.from({ length: 1000 }, (_, index) => {
        const id = offset + index;
        return {
          _id: id,
          _importdate: { date: process.env.TPE_TEST_SOURCE_DATE },
          "行政區": districts[id % districts.length],
          "地點": "清運點" + id,
          "經度": "121.5",
          "緯度": id < Number(process.env.TPE_BAD_POINTS) ? "25.04,121" : "25.04",
          "抵達時間": "2350",
          "離開時間": "2410",
        };
      });
      if (offset === 1000 && process.env.TPE_TEST_PARTIAL === "yes") results.pop();
      return Response.json({ result: { offset, count: 3000, results } });
    };
  `;
  const script = fileURLToPath(new URL("../scripts/fetch-data.mjs", import.meta.url));
  function sync(sourceDate, partial = "no", badPoints = 0) {
    const run = spawnSync(process.execPath, ["--import", `data:text/javascript,${encodeURIComponent(mockFetch)}`, script], {
      cwd: dir,
      encoding: "utf8",
      env: { ...process.env, TPE_TEST_SOURCE_DATE: sourceDate, TPE_TEST_PARTIAL: partial, TPE_BAD_POINTS: badPoints },
    });
    assert.ifError(run.error);
    return run;
  }

  const first = sync("2026-12-03 09:00:00");
  assert.equal(first.status, 0, first.stderr);
  const originalIndex = readFileSync(index, "utf8");
  const originalDistrict = readFileSync(district, "utf8");
  const modified = statSync(district, { bigint: true }).mtimeNs;
  assert.equal(JSON.parse(originalIndex).updated, "2026/12/3");

  const unchanged = sync("2026-12-10 09:00:00");
  assert.equal(unchanged.status, 0, unchanged.stderr);
  assert.match(unchanged.stdout, /No data changes/);
  const incomplete = sync("2026-12-17 09:00:00", "yes");
  assert.notEqual(incomplete.status, 0);
  assert.match(incomplete.stderr, /Incomplete or changed dataset at offset 1000/);
  assert.equal(readFileSync(index, "utf8"), originalIndex);
  assert.equal(readFileSync(district, "utf8"), originalDistrict);
  assert.equal(statSync(district, { bigint: true }).mtimeNs, modified);
  assert.equal(readFileSync(bins, "utf8"), '{"unchanged":true}');

  const multiple = sync("2026-12-18 09:00:00", "no", 2);
  assert.notEqual(multiple.status, 0);
  assert.equal(readFileSync(index, "utf8"), originalIndex);
  const isolated = sync("2026-12-18 09:00:00", "no", 1);
  assert.equal(isolated.status, 0, isolated.stderr);
  assert.match(isolated.stderr, /Omitted from map/);
  const { stops } = JSON.parse(readFileSync(join(dataDir, "中正區.json")));
  assert.deepEqual(stops.find(s => s[0] === "清運點0").slice(2, 5), ["23:50", 0, 0]);
  assert.equal(stops.filter(s => !s[3]).length, 1);
});

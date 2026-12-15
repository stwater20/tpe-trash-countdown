import assert from "node:assert/strict";
import test from "node:test";
import "../assets/municipal.js";

const { parse } = globalThis.MunicipalFeed;
const UNKNOWN = "???????";

function tainanRows() {
  const districts = `七股區 下營區 中西區 仁德區 佳里區 六甲區 北區 北門區 南化區 南區 善化區 大內區 學甲區
    安南區 安定區 安平區 官田區 將軍區 山上區 左鎮區 後壁區 新化區 新市區 新營區 東區 東山區 柳營區
    楠西區 歸仁區 永康區 玉井區 白河區 西港區 關廟區 鹽水區 麻豆區`.split(/\s+/);
  const largerDistricts = {
    中西區: 700, 仁德區: 560, 北區: 850, 南區: 500, 安南區: 1150, 安定區: 460,
    安平區: 500, 新營區: 390, 東區: 750, 柳營區: 390, 永康區: 1270,
  };
  return districts.flatMap(AREA => Array.from({ length: largerDistricts[AREA] || 300 }, (_, i) => ({
    AREA, POINTNAME: `測試街${i}號`, VILLAGE: "測試里", TIME: "18:00", LONGITUDE: 120.31, LATITUDE: 23.02,
    WORKDAY: "一、四", RECYCLEDAY: "日", ROUTEID: "52",
  })));
}

function taichungRecord(area, caption) {
  const row = { area, village: "測試里", car_licence: "ABC-1234", caption, task_type: "沿街" };
  for (const kind of ["g", "r"]) {
    for (let day = 1; day <= 7; day++) {
      row[`${kind}_d${day}_time_s`] = day === 1 ? "9:05" : "";
      row[`${kind}_d${day}_time_e`] = day === 1 ? "09:10" : "";
    }
  }
  return row;
}

function taichungRows() {
  const districts = `中區 北區 北屯區 南區 南屯區 后里區 和平區 外埔區 大安區 大甲區 大肚區 大里區 大雅區 太平區
    新社區 東勢區 東區 梧棲區 沙鹿區 清水區 潭子區 烏日區 石岡區 神岡區 西區 西屯區 豐原區 霧峰區 龍井區`.split(/\s+/);
  const largerDistricts = {
    北區: 950, 北屯區: 3400, 南區: 1900, 大里區: 2250, 太平區: 2450,
    東區: 1850, 沙鹿區: 1900, 西區: 1200, 西屯區: 3000,
  };
  return districts.flatMap(area => Array.from({ length: largerDistricts[area] || 900 }, (_, i) =>
    taichungRecord(area, `測試街${i}號`)));
}

const tainanJSON = data => JSON.stringify({ success: true, data });
const csvRecord = values => values.map(value => `"${value.replaceAll('"', '""')}"`).join(",");

test("Tainan preserves service weekdays, coordinates and midnight, with uncertain notes gated", () => {
  const rows = tainanRows();
  const normal = { ...rows[0], POINTNAME: "週日也回收", TIME: "24:09" };
  const caution = { ...normal, POINTNAME: "另一站（隔週）" };
  rows.push(normal, { ...normal }, caution);
  const stops = parse("tainan", "\ufeff" + tainanJSON(rows));
  assert.equal(stops.length, rows.length - 1);
  assert.deepEqual(stops.find(row => row[0] === normal.POINTNAME), [
    "週日也回收", normal.AREA, "24:09", 120.31, 23.02, "0100100", "1000000", UNKNOWN,
    "路線 52", null, "測試里",
  ]);
  assert.deepEqual(stops.find(row => row[0] === caution.POINTNAME).slice(5, 8), [UNKNOWN, UNKNOWN, UNKNOWN]);
});

test("Taichung CSV and JSON preserve the same arrival windows and handle the known final empty CSV field", () => {
  const rows = taichungRows();
  const special = { ...taichungRecord("中區", '門牌 "有字",\n再一行'), g_d7_time_s: "24:02",
    g_d7_time_e: "24:11", r_d2_time_s: "19:01" };
  const plant = { ...special, caption: "焚化廠測試點", task_type: "往廠" };
  const incomplete = { ...special, caption: "時間錯誤測試點", g_d1_time_s: "" };
  const caution = { ...special, caption: "暫停的站點" };
  const last = taichungRecord("中區", "檔尾最後一站");
  rows.push(special, plant, incomplete, caution);
  const headers = Object.keys(rows[0]);
  const csv = "\ufeff\ufeff" + [csvRecord(headers), ...rows.map(row => csvRecord(headers.map(key => row[key])))].join("\r\n");
  const lastRow = csvRecord(headers.map(key => last[key]));
  const parsedCSV = parse("taichung", csv + "\r\n" + lastRow.slice(0, -1));
  const parsedJSON = parse("taichung", JSON.stringify([...rows, last]));
  assert.deepEqual(parsedCSV, parsedJSON);
  assert.deepEqual(parsedCSV.filter(row => row[0] === special.caption).map(row => [row[2], row[9], ...row.slice(5, 8)]), [
    ["09:05", "09:10", "0100000", "0100000", UNKNOWN],
    ["19:01", null, "0000000", "0010000", UNKNOWN],
    ["24:02", "24:11", "1000000", "0000000", UNKNOWN],
  ]);
  assert(!parsedCSV.some(row => row[0] === plant.caption || row[0] === incomplete.caption));
  const cautionStops = parsedCSV.filter(row => row[0] === caution.caption);
  assert.equal(cautionStops.length, 3);
  assert(cautionStops.every(row => row.slice(5, 8).every(value => value === UNKNOWN)));
});

test("Taichung rejects CSV damage outside the confirmed empty departure exception", () => {
  const row = taichungRecord("中區", "最後一站");
  const header = csvRecord(Object.keys(row));
  const record = csvRecord(Object.values(row));
  assert.throws(() => parse("taichung", `${header}\r\n${record.slice(0, -3)}`), /Incomplete Taichung CSV row/);
  assert.throws(() => parse("taichung", `${header}\r\n${record.slice(0, -1)}23:15`), /Unclosed quoted CSV field/);
  const sunday = csvRecord(Object.values({ ...row, r_d7_time_s: "23:15" }));
  assert.throws(() => parse("taichung", `${header}\r\n${sunday.slice(0, -1)}`), /Unclosed quoted CSV field/);
  assert.throws(() => parse("taichung", `${header.replace("r_d7_time_e", "unknown")}\r\n${record}`), /CSV headers/);
  assert.throws(() => parse("taichung", JSON.stringify([{ ...row, g_d1_time_e: "17:62" }])), /Too many.*invalid times/);
});

test("district and category losses fail closed even if the citywide schedule is large enough", () => {
  const rows = tainanRows();
  assert.throws(() => parse("tainan", tainanJSON(rows.filter(row => row.AREA !== "七股區"))), /coverage in 七股區/);
  assert.throws(() => parse("tainan", tainanJSON(rows.map(row => row.AREA === "七股區" ?
    { ...row, RECYCLEDAY: "無清運" } : row))), /coverage in 七股區/);
  assert.throws(() => parse("tainan", tainanJSON([{ ...rows[0], LONGITUDE: "120x" }, ...rows.slice(1)])), /Coordinate/);
  assert.throws(() => parse("tainan", tainanJSON(rows.slice(0, 100))), /Incomplete tainan schedule/);
});

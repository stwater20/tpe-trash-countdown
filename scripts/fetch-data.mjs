// 抓取臺北市垃圾車點位路線資訊（data.taipei），輸出各行政區 JSON
// 資料集：https://data.taipei/dataset/detail?id=6bb3304b-4f46-4bb0-8cd1-60c66dcd1cae
import { mkdir, writeFile } from "node:fs/promises";

const RID = "a6e90031-7ec4-4089-afb5-361a4efe7202";
const BASE = `https://data.taipei/api/v1/dataset/${RID}?scope=resourceAquire`;
const LIMIT = 1000;

async function fetchAll() {
  const all = [];
  const seen = new Set();
  let offset = 0;
  let count = Infinity;
  while (offset < count) {
    const res = await fetch(`${BASE}&limit=${LIMIT}&offset=${offset}`, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`HTTP ${res.status} at offset ${offset}`);
    const { result } = await res.json();
    if (!Number.isInteger(result?.count) || result.count < 3000 || !Array.isArray(result.results)) {
      throw new Error(`Invalid dataset at offset ${offset}; keeping existing data`);
    }
    if (offset === 0) count = result.count;
    if (result.count !== count || result.offset !== offset || result.results.length !== Math.min(LIMIT, count - offset)) {
      throw new Error(`Incomplete or changed dataset at offset ${offset}; keeping existing data`);
    }
    for (const row of result.results) {
      if (!Number.isInteger(row?._id) || seen.has(row._id)) {
        throw new Error(`Missing or duplicate record ID at offset ${offset}; keeping existing data`);
      }
      seen.add(row._id);
      all.push(row);
    }
    offset += result.results.length;
    console.log(`fetched ${all.length}/${count}`);
  }
  return all;
}

function arrivalTime(row) {
  const raw = row["抵達時間"];
  const match = /^(\d{1,2}):?([0-5]\d)$/.exec(String(raw ?? "").trim());
  if (!match || Number(match[1]) > 24) {
    throw new Error(`Invalid arrival time ${JSON.stringify(raw)} in record ${row._id} (${row["行政區"]} ${row["地點"]})`);
  }
  // 官方以 24:xx 表示收運日隔天凌晨，沿用原時間以保留日期規則和既有分享連結。
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

// 臺北市：週三、週日停收（一般垃圾、廚餘、資源回收皆同）
// 資源回收類別：週一、五收平面類；週二、四、六收立體類（前端顯示說明）
const DAYS = "0110111"; // 日一二三四五六
const DISTRICTS = new Set([
  "中正區", "大同區", "中山區", "松山區", "大安區", "萬華區",
  "信義區", "士林區", "北投區", "內湖區", "南港區", "文山區"
]);

const rows = await fetchAll();
const byCity = {};
for (const r of rows) {
  const city = (r["行政區"] || "").trim();
  const spot = (r["地點"] || "").trim();
  if (!DISTRICTS.has(city) || !spot) throw new Error(`Invalid district or stop name in record ${r._id}`);
  (byCity[city] ??= []).push([
    spot,                                   // 0 名稱（地點）
    (r["里別"] || "").trim(),               // 1 里別
    arrivalTime(r),                          // 2 抵達時間 HH:MM
    +r["經度"] || 0,                        // 3 經度
    +r["緯度"] || 0,                        // 4 緯度
    DAYS,                                   // 5 垃圾（週別旗標，日~六）
    DAYS,                                   // 6 回收
    DAYS,                                   // 7 廚餘
    `${(r["路線"] || "").trim()} ${(r["車次"] || "").trim()}`.trim() // 8 路線車次
  ]);
}

// Refuse incomplete upstream snapshots before modifying any existing data.
if (Object.keys(byCity).length !== DISTRICTS.size) throw new Error("Incomplete district coverage; keeping existing data");
await mkdir("data", { recursive: true });

let total = 0;
const cities = [];
for (const [city, stops] of Object.entries(byCity).sort((a, b) => a[0].localeCompare(b[0], "zh-Hant"))) {
  stops.sort((a, b) => a[0].localeCompare(b[0], "zh-Hant") || a[2].localeCompare(b[2]));
  await writeFile(`data/${city}.json`, JSON.stringify({ stops }));
  cities.push({ name: city, n: stops.length });
  total += stops.length;
}
await writeFile("data/index.json", JSON.stringify({
  updated: new Date().toLocaleDateString("zh-TW", { timeZone: "Asia/Taipei" }),
  total, cities
}));
console.log(`done: ${total} stops, ${cities.length} districts`);

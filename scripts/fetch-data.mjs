// 抓取臺北市垃圾車點位路線資訊（data.taipei），輸出各行政區 JSON
// 資料集：https://data.taipei/dataset/detail?id=6bb3304b-4f46-4bb0-8cd1-60c66dcd1cae
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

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

function parseTime(raw) {
  const match = /^(\d{1,2}):?([0-5]\d)$/.exec(String(raw ?? "").trim());
  return match && Number(match[1]) <= 24 ? `${match[1].padStart(2, "0")}:${match[2]}` : null;
}

// 官方以 24:xx 表示收運日隔天凌晨，沿用原時間和日期規則。
export function stopTimes(row) {
  const arrival = parseTime(row["抵達時間"]);
  if (!arrival) {
    throw new Error(`Invalid arrival time ${JSON.stringify(row["抵達時間"])} in record ${row._id} (${row["行政區"]} ${row["地點"]})`);
  }
  const departure = parseTime(row["離開時間"]);
  return [arrival, departure && departure >= arrival ? departure : null];
}

// 臺北市例行收運為週一、二、四、五、六，以下按週日到週六排列。
const DAYS = "0110111";
const NO_DAYS = "0000000";
const WEEKDAYS = "日一二三四五六";
const WEEKDAY_NOTE = /^(?:每)?((?:週|周|星期)[日天一二三四五六](?:[、,.](?:週|周|星期)?[日天一二三四五六])*)(無收運|不收運|停收|收運|回收車(?:收運)?)(?:,採沿途沿線播放音樂方式收運)?$/;
const RECYCLE_ONLY = /^(?:由)?回收車(?:收運)?$/;

export function stopServiceFlags(spot, warn = console.warn) {
  let defaultFlags = [DAYS, DAYS, DAYS];
  const rules = [];
  for (const [, rawNote] of spot.normalize("NFKC").matchAll(/\(([^()]*)\)/g)) {
    const note = rawNote.replace(/\s+/g, "");
    if (RECYCLE_ONLY.test(note)) defaultFlags = [NO_DAYS, DAYS, NO_DAYS];
    if (note === "垃圾車") defaultFlags = [DAYS, NO_DAYS, NO_DAYS];
    if (note === "廚餘車不停") defaultFlags[2] = NO_DAYS;
    const rule = WEEKDAY_NOTE.exec(note);
    if (rule) {
      rules.push(rule);
    } else if (/(?:週|周|星期)[日天一二三四五六]/.test(note)) {
      warn(`Unparsed weekday note: ${spot}`);
    }
  }
  if (rules.length > 1) warn(`Multiple weekday notes: ${spot}`);
  if (rules.length !== 1) return defaultFlags;

  const [, dayList, service] = rules[0];
  const days = [...dayList.replaceAll("天", "日")].filter(day => WEEKDAYS.includes(day));
  const included = [...WEEKDAYS].map(day => days.includes(day) ? "1" : "0").join("");
  if (service.startsWith("回收車")) return [NO_DAYS, included, NO_DAYS];
  const excluded = service !== "收運";
  return defaultFlags.map(flags => [...flags].map((flag, i) => {
    if (excluded) return included[i] === "1" ? "0" : flag;
    return flags === NO_DAYS ? "0" : included[i];
  }).join(""));
}

const DISTRICTS = new Set([
  "中正區", "大同區", "中山區", "松山區", "大安區", "萬華區",
  "信義區", "士林區", "北投區", "內湖區", "南港區", "文山區"
]);

async function readSnapshotFile(path) {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return null;
  }
}

async function main() {
  const rows = await fetchAll();
  const byCity = {};
  for (const r of rows) {
    const city = (r["行政區"] || "").trim();
    const spot = (r["地點"] || "").trim();
    if (!DISTRICTS.has(city) || !spot) throw new Error(`Invalid district or stop name in record ${r._id}`);
    const [arrival, departure] = stopTimes(r);
    let uncertainDays = false;
    const flags = stopServiceFlags(spot, note => {
      uncertainDays = true;
      console.warn(note);
    });
    (byCity[city] ??= []).push([
      spot,                                   // 0 名稱（地點）
      (r["里別"] || "").trim(),               // 1 里別
      arrival,                                // 2 抵達時間 HH:MM
      +r["經度"] || 0,                        // 3 經度
      +r["緯度"] || 0,                        // 4 緯度
      ...flags,                                // 5–7 一般垃圾、資源回收、廚餘的週別旗標
      `${(r["路線"] || "").trim()} ${(r["車次"] || "").trim()}`.trim(), // 8 路線車次
      departure,                              // 9 離開時間 HH:MM，無可靠來源時使用 null
      ...(uncertainDays ? [true] : [])         // 10 選填，星期備註待確認
    ]);
  }

  // 確認全部分頁及行政區都有效後，才寫入新資料。
  if (Object.keys(byCity).length !== DISTRICTS.size) throw new Error("Incomplete district coverage; keeping existing data");

  const cities = [];
  const changedFiles = [];
  for (const [city, stops] of Object.entries(byCity).sort((a, b) => a[0].localeCompare(b[0], "zh-Hant"))) {
    stops.sort((a, b) => a[0].localeCompare(b[0], "zh-Hant") || a[2].localeCompare(b[2]));
    const path = `data/${city}.json`;
    const snapshot = JSON.stringify({ stops });
    if (await readSnapshotFile(path) !== snapshot) changedFiles.push([path, snapshot]);
    cities.push({ name: city, n: stops.length });
  }

  const total = rows.length;
  const indexPath = "data/index.json";
  const previousIndex = JSON.parse(await readSnapshotFile(indexPath)) ?? {};
  if (!changedFiles.length && previousIndex.updated && previousIndex.total === total && JSON.stringify(previousIndex.cities) === JSON.stringify(cities)) {
    console.log(`No data changes (${total} stops, ${cities.length} districts)`);
    return;
  }

  // 開放資料的匯入日期與這支腳本的執行日期可能不同。
  const sourceDate = /^(\d{4})-(\d{2})-(\d{2})(?: |$)/.exec(rows[0]._importdate?.date);
  const updated = sourceDate
    ? `${sourceDate[1]}/${Number(sourceDate[2])}/${Number(sourceDate[3])}`
    : new Date().toLocaleDateString("zh-TW", { timeZone: "Asia/Taipei" });
  const index = JSON.stringify({ updated, total, cities });
  if (JSON.stringify(previousIndex) !== index) changedFiles.push([indexPath, index]);

  await mkdir("data", { recursive: true });
  for (const [path, content] of changedFiles) await writeFile(path, content);
  console.log(`done: ${total} stops, ${cities.length} districts, ${changedFiles.length} files updated`);
}

if (resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) await main();

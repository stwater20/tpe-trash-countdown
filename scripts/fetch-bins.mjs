// 抓取臺北市行人專用清潔箱（data.taipei，臺北市政府環境保護局），輸出 data/bins.json
// 資料集：https://data.gov.tw/dataset/121355
// 資料不完整或座標異常時直接失敗，保留既有檔案
import { mkdir, writeFile } from "node:fs/promises";

const RESOURCES = {
  bins: { rid: "267d550f-c6ec-46e0-b8af-fd5a464eb098", min: 300 },   // 總表：每個清潔箱一筆
  venues: { rid: "2030d728-9597-437d-81a4-cf2a44c7f114", min: 50 }    // 景點商圈周邊：場域自行設置，每筆是地點＋數量
};
const DISTRICTS = new Set([
  "中正區", "大同區", "中山區", "松山區", "大安區", "萬華區",
  "信義區", "士林區", "北投區", "內湖區", "南港區", "文山區"
]);
// 臺北市大致範圍，擋掉經緯度顛倒或缺漏的資料
const inTaipei = (lon, lat) => lon > 121.4 && lon < 121.7 && lat > 24.95 && lat < 25.22;

async function fetchResource(rid, min) {
  const url = `https://data.taipei/api/v1/dataset/${rid}?scope=resourceAquire&limit=5000&offset=0`;
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${rid}`);
  const { result } = await res.json();
  if (!Number.isInteger(result?.count) || !Array.isArray(result.results) || result.results.length !== result.count) {
    throw new Error(`Incomplete resource ${rid}; keeping existing data`);
  }
  if (result.count < min) throw new Error(`Only ${result.count} rows in ${rid} (expected ≥ ${min}); keeping existing data`);
  return result.results;
}

// 官方資料偶有手誤：多一個小數點（121.513.652）或經緯度顛倒，能確定意思的就修正
const num = v => {
  const s = String(v ?? "").trim();
  const i = s.indexOf(".");
  return Number(i < 0 ? s : s.slice(0, i + 1) + s.slice(i + 1).replace(/\./g, ""));
};
function coords(r) {
  let lon = num(r["經度"]), lat = num(r["緯度"]);
  if (!inTaipei(lon, lat) && inTaipei(lat, lon)) [lon, lat] = [lat, lon];
  return inTaipei(lon, lat) ? [lon, lat] : null;
}

function parse(rows, label) {
  let imported = "";
  const skipped = [];
  const out = [];
  for (const r of rows) {
    const district = String(r["行政區"] ?? "").trim();
    const name = String(r["地址"] ?? "").trim();
    if (!DISTRICTS.has(district) || !name) throw new Error(`Invalid district or address in ${label} record ${r._id}`);
    const c = coords(r);
    if (!c) { skipped.push(`${r._id} ${name} (${r["經度"]}, ${r["緯度"]})`); continue; }
    const date = String(r._importdate?.date ?? "").slice(0, 10);
    if (date > imported) imported = date;
    out.push([district, name, Math.round(c[0] * 1e6) / 1e6, Math.round(c[1] * 1e6) / 1e6,
      String(r["備註"] ?? "").trim(), String(r["設置單位"] ?? "").trim()]);
  }
  if (skipped.length) console.warn(`${label}: skipped ${skipped.length} rows with unusable coordinates:\n  ${skipped.join("\n  ")}`);
  if (skipped.length > rows.length * 0.05) throw new Error(`Too many unusable rows in ${label}; keeping existing data`);
  out.sort((a, b) => a[0].localeCompare(b[0], "zh-Hant") || a[1].localeCompare(b[1], "zh-Hant"));
  return { rows: out, imported };
}

const bins = parse(await fetchResource(RESOURCES.bins.rid, RESOURCES.bins.min), "bins");
const venues = parse(await fetchResource(RESOURCES.venues.rid, RESOURCES.venues.min), "venues");
await mkdir("data", { recursive: true });
await writeFile("data/bins.json", JSON.stringify({
  // 官方資料最後匯入日（data.taipei 的 _importdate），不是本站抓取日
  updated: [bins.imported, venues.imported].sort().pop(),
  fields: ["行政區", "地址", "經度", "緯度", "備註", "設置單位"],
  bins: bins.rows,
  venues: venues.rows
}));
console.log(`done: ${bins.rows.length} bins, ${venues.rows.length} venues, updated ${bins.imported}`);

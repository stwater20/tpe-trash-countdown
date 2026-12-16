// 抓取臺北市社會福利團體（機構）設置舊衣回收設施據點（data.taipei，臺北市政府環境保護局），輸出 data/clothes.json
// 資料集：https://data.gov.tw/dataset/147163
// data.taipei 每次最多回 1000 筆，需分頁；資料不完整時直接失敗，保留既有檔案
import { mkdir, writeFile } from "node:fs/promises";

const RID = "67d4ce6f-3137-4e6f-b490-fd127ccdff5b";
const LIMIT = 1000;
const DISTRICTS = new Set([
  "中正區", "大同區", "中山區", "松山區", "大安區", "萬華區",
  "信義區", "士林區", "北投區", "內湖區", "南港區", "文山區"
]);
const inTaipei = (lon, lat) => lon > 121.4 && lon < 121.7 && lat > 24.95 && lat < 25.22;
// 官方資料偶有手誤：多餘的小數點（25.0529210.）或經緯度顛倒，能確定意思的就修正；其餘座標設為 null，據點仍可依地址查到
const num = v => {
  const s = String(v ?? "").trim().replace(/\.+$/, "");
  const i = s.indexOf(".");
  return s ? Number(i < 0 ? s : s.slice(0, i + 1) + s.slice(i + 1).replace(/\./g, "")) : NaN;
};
function coords(r) {
  let lon = num(r["經度"]), lat = num(r["緯度"]);
  if (!inTaipei(lon, lat) && inTaipei(lat, lon)) [lon, lat] = [lat, lon];
  return inTaipei(lon, lat) ? [Math.round(lon * 1e6) / 1e6, Math.round(lat * 1e6) / 1e6] : null;
}

async function fetchAll() {
  const all = [], seen = new Set();
  let offset = 0, count = Infinity;
  while (offset < count) {
    const url = `https://data.taipei/api/v1/dataset/${RID}?scope=resourceAquire&limit=${LIMIT}&offset=${offset}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`HTTP ${res.status} at offset ${offset}`);
    const { result } = await res.json();
    if (!Number.isInteger(result?.count) || !Array.isArray(result.results)) throw new Error(`Invalid response at offset ${offset}`);
    if (offset === 0) count = result.count;
    if (result.count !== count || result.results.length !== Math.min(LIMIT, count - offset)) {
      throw new Error(`Incomplete or changed dataset at offset ${offset}; keeping existing data`);
    }
    for (const row of result.results) {
      if (!Number.isInteger(row?._id) || seen.has(row._id)) throw new Error(`Missing or duplicate record ID at offset ${offset}`);
      seen.add(row._id);
      all.push(row);
    }
    offset += result.results.length;
  }
  if (all.length < 500) throw new Error(`Only ${all.length} rows (expected ≥ 500); keeping existing data`);
  return all;
}

const rows = await fetchAll();
let updated = "";
const noCoords = [];
const spots = rows.map(r => {
  const district = String(r["行政區"] ?? "").trim();
  const address = String(r["臺北市核准地點"] ?? "").trim();
  if (!DISTRICTS.has(district) || !address) throw new Error(`Invalid district or address in record ${r._id}`);
  const c = coords(r);
  if (!c) noCoords.push(`${r._id} ${address} (${r["經度"]}, ${r["緯度"]})`);
  const date = String(r._importdate?.date ?? "").slice(0, 10);
  if (date > updated) updated = date;
  let village = String(r["里別"] ?? "").trim();
  if (village && !village.endsWith("里")) village += "里";
  return [district, village, address, String(r["團體名稱"] ?? "").trim(), String(r["電話"] ?? "").trim(),
    c ? c[0] : null, c ? c[1] : null, String(r["核准編號"] ?? "").trim()];
});
if (noCoords.length) console.warn(`${noCoords.length} rows without usable coordinates (kept, listed by address):\n  ${noCoords.join("\n  ")}`);
if (noCoords.length > rows.length * 0.1) throw new Error("Too many rows without coordinates; keeping existing data");
spots.sort((a, b) => a[0].localeCompare(b[0], "zh-Hant") || a[1].localeCompare(b[1], "zh-Hant") || a[2].localeCompare(b[2], "zh-Hant"));
await mkdir("data", { recursive: true });
await writeFile("data/clothes.json", JSON.stringify({
  updated,   // 官方資料最後匯入日（data.taipei 的 _importdate）
  fields: ["行政區", "里別", "核准地點", "團體名稱", "電話", "經度", "緯度", "核准編號"],
  spots
}));
console.log(`done: ${spots.length} spots, ${noCoords.length} without coordinates, updated ${updated}`);

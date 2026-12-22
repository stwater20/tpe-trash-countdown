// Refresh geographic search shortcuts only. The live schedule is never stored in this catalogue.
import { readFile, readdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import "../assets/municipal.js";

function places(stops) {
  const groups = new Map();
  for (const [address, district, , , , trash, recycle, kitchen, , , village] of stops) {
    if (![trash, recycle, kitchen].some(mask => mask.includes("1"))) continue;
    if (!/^[一-鿿]{2,8}[鄉鎮市區]$|^[一-鿿]區$/.test(district)) throw Error("Unexpected district " + district);
    if (!groups.has(district)) groups.set(district, new Map());
    const scores = groups.get(district);
    const road = address.split(district).pop().trim().match(/^([一-鿿]{2,5}?(?:路|街|大道))/)?.[1];
    const place = road && !/[至往鄰號從與里村縣鄉鎮]|^台灣|清運|其他道路|^(社區|產業)道路$/.test(road) ? road : /^[一-鿿]{2,4}[村里]$/.test(village) ? village : null;
    if (place) scores.set(place, (scores.get(place) || 0) + 1);
  }
  return Object.fromEntries([...groups.keys()].sort().map(d => [d,
    [...groups.get(d)].sort((a,b) => b[1] - a[1]).slice(0,4).map(([name]) => name)]));
}

const catalogue = {};
for (const file of (await readdir("data/tw")).filter(f => f.endsWith(".status.json")).sort()) {
  const slug = file.split(".")[0];
  const status = JSON.parse(await readFile("data/tw/" + file));
  const bytes = await readFile("data/tw/" + slug + ".json");
  const { stops } = JSON.parse(bytes);
  if (!status.ok || Date.parse(status.expires) <= Date.now() || status.count !== stops.length ||
      createHash("sha256").update(bytes).digest("hex") !== status.version) throw Error("Unverified schedule " + slug);
  if (new Set(stops.map(s => s[1])).size > 1) catalogue[slug] = places(stops);
}
for (const [slug, url] of Object.entries(MunicipalFeed.urls)) {
  const res = await fetch(url, { signal: AbortSignal.timeout(45000) });
  if (res.status !== 200) throw Error(slug + " HTTP " + res.status);
  catalogue[slug] = places(MunicipalFeed.parse(slug, await res.text()));
}
const lines = JSON.stringify(catalogue, null, 2).replace(/\[\n +([^\]]+)\n +\]/g, (_, list) => "[" + list.replace(/\n +/g, " ") + "]");
await writeFile("scripts/districts.json", lines + "\n");

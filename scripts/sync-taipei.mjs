// Verify the complete Taipei snapshot and publish an independent freshness record.
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const IMPORTER = fileURLToPath(new URL("./fetch-data.mjs", import.meta.url));
const DISTRICTS = ["中正區", "大同區", "中山區", "松山區", "大安區", "萬華區",
  "信義區", "士林區", "北投區", "內湖區", "南港區", "文山區"];
const FILES = ["index", ...DISTRICTS];
const STATUS = "index.status.json";
const CLOCK = /^(?:[01]\d|2[0-4]):[0-5]\d$/;
const DAYS = /^[01?]{7}$/;
const FRESH_FOR = 9 * 24 * 60 * 60 * 1000;

async function readSnapshot(directory) {
  const files = new Map();
  for (const name of FILES) {
    try {
      files.set(name, await readFile(join(directory, `${name}.json`)));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  return files;
}

function validateStop(stop, district) {
  if (!Array.isArray(stop) || stop.length < 9 || stop.length > 11 ||
      ![0, 1, 2, 5, 6, 7, 8].every(i => typeof stop[i] === "string")) throw new Error(`Invalid stop in ${district}`);
  const [address, , arrival, longitude, latitude, garbage, recycling, food, , departure, uncertain] = stop;
  const validCoordinates = (longitude === 0 && latitude === 0) ||
    (Number.isFinite(longitude) && Number.isFinite(latitude) &&
      longitude > 120 && longitude < 122.2 && latitude > 24 && latitude < 26);
  const isTime = time => typeof time === "string" && time.length === 5 && CLOCK.test(time);
  if (!address.trim() || !isTime(arrival) || !validCoordinates ||
      ![garbage, recycling, food].every(flags => flags.length === 7 && DAYS.test(flags)) ||
      !(departure == null || isTime(departure) && departure >= arrival) ||
      !(stop.length < 11 || typeof uncertain === "boolean")) throw new Error(`Invalid stop in ${district}`);
}

function validateSnapshot(files, previous, now) {
  if (files.size !== FILES.length) throw new Error("Incomplete Taipei schedule files");
  const index = JSON.parse(files.get("index"));
  const previousCities = previous.has("index") ? JSON.parse(previous.get("index")).cities : [];
  const [year, month, day] = String(index.updated).split("/").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const latest = new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10);
  if (index.updated !== `${year}/${month}/${day}` || !Number.isInteger(year) ||
      date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day ||
      date.toISOString().slice(0, 10) > latest || !Number.isInteger(index.total) || index.total < 3000 ||
      !Array.isArray(index.cities) || index.cities.length !== DISTRICTS.length ||
      new Set(index.cities.map(city => city.name)).size !== DISTRICTS.length) {
    throw new Error("Invalid Taipei schedule index");
  }
  let total = 0;
  for (const { name, n } of index.cities) {
    if (!DISTRICTS.includes(name) || !Number.isInteger(n) || n <= 0 || !files.has(name)) {
      throw new Error(`Missing or invalid district ${name}`);
    }
    const { stops } = JSON.parse(files.get(name));
    if (!Array.isArray(stops) || stops.length !== n) throw new Error(`Incomplete district ${name}`);
    for (const stop of stops) validateStop(stop, name);
    const oldCount = previousCities.find(city => city.name === name)?.n;
    if (Number.isInteger(oldCount) && n < oldCount * 0.9) {
      throw new Error(`Schedule dropped by over 10% in ${name}`);
    }
    total += n;
  }
  if (total !== index.total) throw new Error("Taipei schedule total does not match its districts");
}

async function atomicWrite(path, bytes) {
  const staged = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(staged, bytes, { flag: "wx" });
    await rename(staged, path);
  } finally {
    await rm(staged, { force: true });
  }
}

const writeStatus = (directory, value) =>
  atomicWrite(join(directory, STATUS), JSON.stringify(value) + "\n");

function runImporter(workspace) {
  execFileSync(process.execPath, [IMPORTER], { cwd: workspace, stdio: "inherit", timeout: 240000 });
}

export async function syncTaipei(root, { importer = runImporter, now = () => new Date() } = {}) {
  const data = join(root, "data");
  await mkdir(data, { recursive: true });
  const changed = [];
  let previous, workspace;
  try {
    previous = await readSnapshot(data);
    workspace = await mkdtemp(join(tmpdir(), "taipei-sync-"));
    const candidateData = join(workspace, "data");
    await mkdir(candidateData);
    for (const [name, bytes] of previous) await writeFile(join(candidateData, `${name}.json`), bytes);
    await importer(workspace);

    const candidate = await readSnapshot(candidateData);
    const checked = now();
    validateSnapshot(candidate, previous, checked);
    const files = {};
    for (const [name, bytes] of candidate) {
      files[name] = createHash("sha256").update(bytes).digest("hex");
      if (previous.get(name)?.equals(bytes)) continue;
      await atomicWrite(join(data, `${name}.json`), bytes);
      changed.push(name);
    }
    await writeStatus(data, { ok: true, checked: checked.toISOString(),
      expires: new Date(checked.getTime() + FRESH_FOR).toISOString(), files });
    return changed;
  } catch (error) {
    // Invalidate the health record even if restoring one of the files fails.
    try {
      await writeStatus(data, { ok: false, checked: now().toISOString() });
    } finally {
      for (const name of changed.reverse()) {
        const path = join(data, `${name}.json`);
        if (previous.has(name)) await atomicWrite(path, previous.get(name));
        else await rm(path, { force: true });
      }
    }
    throw error;
  } finally {
    if (workspace) await rm(workspace, { recursive: true, force: true });
  }
}

if (resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  try {
    const changed = await syncTaipei(process.cwd());
    console.log(`Taipei validated (${changed.length} timetable files changed)`);
  } catch (error) {
    console.error(`Taipei verification failed: ${error.message}`);
    process.exitCode = 1;
  }
}

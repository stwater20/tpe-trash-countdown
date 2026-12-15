// A city is enabled only when the status and timetable belong to the same successful sync.
window.RegionalSchedule = (() => {
  const main = document.querySelector("main[data-region]");
  if (!main) return null;
  const { region: slug, name, agency } = main.dataset;
  const title = document.getElementById("cityPicker").textContent.trim();
  const source = document.getElementById("officialSource").href;
  const districts = new Map();
  const path = "data/tw/" + slug;
  const hasMap = main.hasAttribute("data-map");
  let expires = 0, version, checking = false, disabled = false;
  const useful = () => !disabled && Date.now() < expires;

  function suspend(message = "班表檢查失敗或已過期") {
    if (disabled) return;
    disabled = true;
    main.classList.add("paused");
    document.getElementById("syncNote").textContent = message + "，已暫停查詢、倒數與提醒。請先查看官方資料，或稍後重試。";
    document.getElementById("retrySync").hidden = false;
    document.title = title + "｜班表暫停更新";
    window.TrashMap?.hide();
    document.querySelector(".workspace").inert = true;
    document.getElementById("dayLead").textContent = "班表待確認";
  }
  async function readStatus() {
    const response = await fetch(path + ".status.json?check=" + Math.floor(Date.now() / 60000), {
      cache: "no-store", signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error("sync unavailable");
    const stamp = await response.json();
    const checked = Date.parse(stamp.checked), deadline = Date.parse(stamp.expires);
    const limit = main.hasAttribute("data-weekly") ? 9 : 2;
    if (stamp.ok !== true || !Number.isSafeInteger(stamp.count) || stamp.count < 1 ||
        !(checked <= Date.now() + 300000 && deadline > checked && deadline > Date.now() &&
        deadline - checked <= limit * 86400000) || !/^[a-f0-9]{64}$/.test(stamp.version)) {
      throw new Error("schedule expired");
    }
    if (version && version !== stamp.version) {
      suspend("已有新版班表，請重新載入");
      throw new Error("schedule changed");
    }
    return stamp;
  }
  function confirm(stamp) {
    version = stamp.version;
    expires = Date.parse(stamp.expires);
    const time = new Intl.DateTimeFormat("zh-TW", {
      timeZone: "Asia/Taipei", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    }).format(Date.parse(stamp.checked));
    document.getElementById("syncNote").textContent = "最近同步檢查 " + time + " · " + stamp.count.toLocaleString() + " 筆時段";
  }
  async function verify() {
    if (disabled || checking || !version) return;
    checking = true;
    try { confirm(await readStatus()); } catch { suspend(); }
    finally { checking = false; }
  }
  async function load() {
    const stamp = await readStatus();
    const response = await fetch(path + ".json?v=" + stamp.version.slice(0, 16), { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error("schedule unavailable");
    const bytes = await response.arrayBuffer();
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    if (Array.from(hash, b => b.toString(16).padStart(2, "0")).join("") !== stamp.version) throw new Error("digest mismatch");
    const data = JSON.parse(new TextDecoder().decode(bytes));
    if (data.stops.length !== stamp.count || !stamp.count) throw new Error("incomplete data");
    for (const row of data.stops) {
      const [address, district, at, lon, lat, garbage, recycling, food, route, leave, village, ref] = row;
      if (!districts.has(district)) districts.set(district, []);
      const unknown = ![garbage, recycling, food].some(days => days.includes("1"));
      districts.get(district).push([address, village, at, lon, lat, garbage, recycling, food, route, leave, unknown, ref]);
    }
    confirm(stamp);
    if (!useful()) throw new Error("expired");
    main.classList.remove("pending");
    document.querySelector(".workspace").inert = false;
    const cities = Array.from(districts, ([name, stops]) => ({ name, n: stops.length }));
    return { cities, total: stamp.count, updated: data.updated };
  }
  document.getElementById("retrySync").onclick = () => location.reload();
  setInterval(() => { if (version && !useful()) suspend(); }, 1000);
  setInterval(verify, 15 * 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) verify(); });
  addEventListener("pageshow", event => { if (event.persisted) verify(); });
  addEventListener("online", verify);
  return { slug, name, title, agency, hasMap, source, districts, useful, load, suspend };
})();

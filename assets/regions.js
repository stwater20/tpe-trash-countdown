// A city is enabled only when the status and timetable belong to the same successful sync.
window.RegionalSchedule = (() => {
  const main = document.querySelector("main[data-region]");
  if (!main) return null;
  const { region: slug, name, agency } = main.dataset;
  const title = document.getElementById("cityPicker").textContent.trim();
  const pageTitle = document.title;
  const source = document.getElementById("officialSource").href;
  const districts = new Map();
  let plates;
  const path = "data/tw/" + slug;
  const hasMap = main.hasAttribute("data-map");
  const direct = main.hasAttribute("data-direct");
  const halfDay = 12 * 3600000;
  let expires = 0, version, checking = false, disabled = false;
  const useful = () => !disabled && Date.now() < expires;
  // Keep the district directory and the city search on the same stop identity.
  const stopKey = s => [s[0], s[2], s[8], s[1], s[5], s[6], s[7], s[9], s[3], s[4]].join("|");

  function plateFor(stop) {
    if (!useful()) return "";
    // Taichung supplies car_licence directly. Kaohsiung route labels are
    // not unique, so only use the vehicle assigned to this exact route ID.
    if (slug === "taichung" && /^[a-z0-9]{2,4}-[a-z0-9]{2,4}$/i.test(stop[8])) return stop[8];
    const plate = plates?.[stop[11]];
    return typeof plate === "string" && /^(?:[A-Z]{3}-\d{4}|\d{3}-[A-Z][A-Z0-9])$/.test(plate) ? plate : "";
  }

  // https://www.taichung.gov.tw/3438622/post — only the explicitly announced dates.
  // As in app.js, UTC fields of the supplied Date represent the Taipei wall clock.
  const dayMs = 86400000;
  const exceptions = slug === "taichung" ? new Map([
    [Date.UTC(2027, 0, 1), "元旦改定時定點"],
    [Date.UTC(2027, 0, 3), "例假日停收"]
  ]) : null;
  const serviceException = date => exceptions?.get(Math.floor(date.getTime() / dayMs) * dayMs) ||
    window.Spring2027?.exception(slug, date);
  const exceptionDays = [...(exceptions?.keys() || []), ...(window.Spring2027?.days(slug) || [])];
  let updateNotice;
  if (exceptions) {
    const notice = document.createElement("div");
    notice.id = "serviceNotice";
    notice.className = "notice";
    notice.setAttribute("data-nosnippet", "");
    const line = document.createElement("span");
    const link = document.createElement("a");
    link.href = "https://cleaner.epb.taichung.gov.tw/schedule.aspx";
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "1/1 改定時定點";
    link.setAttribute("aria-label", "1 月 1 日改定時定點，查台中市官方定點班表");
    line.append("台中 ", link, "，1/2 正常，1/3 停收。", document.createElement("br"), "已加入日曆的提醒請自行調整。");
    notice.append(line);
    function refreshNotice() {
      const now = Date.now() + 8 * 3600000;
      const visible = now >= Date.UTC(2026, 11, 29) && now < Date.UTC(2027, 0, 4);
      if (visible && !notice.isConnected) main.querySelector(".sync-state").after(notice);
      else if (!visible && notice.isConnected) notice.remove();
    }
    refreshNotice();
    // Share the expiry check below, including for an open page crossing midnight.
    updateNotice = refreshNotice;
    document.addEventListener("visibilitychange", refreshNotice);
    addEventListener("pageshow", refreshNotice);
  }

  function suspend(message = "班表檢查失敗或已過期") {
    if (disabled) return;
    disabled = true;
    main.classList.add("paused");
    document.getElementById("syncNote").textContent = message + "，已暫停查詢、倒數與提醒。請先查看官方資料，或稍後重試。";
    document.getElementById("retrySync").hidden = false;
    // Clear any stop countdown without turning a temporary fetch error into the indexed title.
    document.title = pageTitle;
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
    return stamp;
  }
  async function digest(bytes) {
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    return Array.from(hash, b => b.toString(16).padStart(2, "0")).join("");
  }
  // The two municipal servers support CORS but time out from hosted runners.
  // Fetch the complete public file, never a selected address or the user's location.
  async function fromCity() {
    const feed = window.MunicipalFeed;
    if (!feed?.urls[slug]) throw new Error("missing importer");
    const response = await fetch(feed.urls[slug], {
      credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store",
      signal: AbortSignal.timeout(45000)
    });
    if (response.status !== 200) throw new Error("schedule unavailable");
    const bytes = await response.arrayBuffer();
    if (!bytes.byteLength || bytes.byteLength > 30000000) throw new Error("unexpected download size");
    const stops = feed.parse(slug, new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    const checked = Date.now();
    const stamp = {
      checked: new Date(checked).toISOString(), expires: new Date(checked + 2 * halfDay).toISOString(),
      count: stops.length, version: await digest(new TextEncoder().encode(JSON.stringify(stops)))
    };
    const updated = new Date(checked + 8 * 3600000).toISOString().slice(0, 10);
    return { stamp, data: { stops, updated } };
  }
  function confirm(stamp) {
    if (disabled) return;
    if (version && version !== stamp.version) {
      suspend("已有新版班表，請重新載入");
      return;
    }
    version = stamp.version;
    expires = Date.parse(stamp.expires);
    const time = new Intl.DateTimeFormat("zh-TW", {
      timeZone: "Asia/Taipei", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    }).format(Date.parse(stamp.checked));
    document.getElementById("syncNote").textContent = document.getElementById("liveBtn")
      ? time + " 已核對"
      : "最近同步檢查 " + time + (main.dataset.district ? "" : " · " + stamp.count.toLocaleString() + " 筆時段");
  }
  async function verify() {
    if (disabled || checking || !version) return;
    if (!useful()) return suspend();
    if (direct && Date.now() < expires - halfDay) return;
    checking = true;
    try { confirm(direct ? (await fromCity()).stamp : await readStatus()); } catch { suspend(); }
    finally { checking = false; }
  }
  async function fromSite() {
    const stamp = await readStatus();
    const response = await fetch(path + ".json?v=" + stamp.version.slice(0, 16), { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error("schedule unavailable");
    const bytes = await response.arrayBuffer();
    if (await digest(bytes) !== stamp.version) throw new Error("digest mismatch");
    const data = JSON.parse(new TextDecoder().decode(bytes));
    if (data.stops.length !== stamp.count || !stamp.count) throw new Error("incomplete data");
    return { stamp, data };
  }
  async function load() {
    if (!window.Spring2027 && ["new-taipei", "taichung"].includes(slug)) throw Error("Missing holiday schedule");
    const { stamp, data } = await (direct ? fromCity() : fromSite());
    if (slug === "kaohsiung") plates = data.plates;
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
  setInterval(() => {
    if (version && !useful()) suspend();
    updateNotice?.();
  }, 1000);
  setInterval(verify, 15 * 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) verify(); });
  addEventListener("pageshow", event => { if (event.persisted) verify(); });
  addEventListener("online", verify);
  return { slug, name, title, agency, hasMap, source, districts, direct, useful, load, suspend,
    stopKey, plateFor, serviceException, exceptionDays };
})();

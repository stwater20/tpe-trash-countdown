const region = window.RegionalSchedule;
if (!region && document.querySelector("main[data-region]")) {
  document.getElementById("syncNote").textContent = "無法核對班表，暫停查詢與倒數，請重新載入。";
  throw new Error("Missing regional schedule validator");
}
const canLocate = !region || region.hasMap;
// Each city leaves one local stamp, shared across tabs and language versions.
try { localStorage.setItem("tpe-trash-stamp/" + (region ? region.slug : "taipei"), "1"); } catch {}
const storageKey = key => region ? "regional/" + region.slug + "/" + key : key;
const storage = {
  getItem(key) { try { return localStorage.getItem(storageKey(key)); } catch { return null; } },
  setItem(key, value) { try { localStorage.setItem(storageKey(key), value); } catch { /* Private browsing may disable persistence. */ } },
  removeItem(key) { try { localStorage.removeItem(storageKey(key)); } catch {} }
};
function readJSON(key, fallback) {
  try { return JSON.parse(storage.getItem(key)) ?? fallback; } catch { return fallback; }
}
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// 台北保留離線班表。最近一次檢查與每個已載入區檔案都相符，才可啟用倒數和提醒。
const taipei = (() => {
  if (region) return null;
  let status, failed = false, checking = false;
  const useful = () => !failed && !!status && Date.now() < Date.parse(status.expires);
  function pause() {
    if (failed) return;
    failed = true;
    const warning = document.createElement("div");
    warning.id = "scheduleWarning";
    warning.className = "notice";
    warning.setAttribute("data-nosnippet", "");
    warning.setAttribute("role", "status");
    warning.textContent = t("無法確認最新班表，暫停倒數與提醒。可查閱上次的時刻表，連線後請重新載入。");
    document.querySelector(".workspace").before(warning);
    if (selStop) renderDetail();
    resultMinute = -1;
    refreshResultTimes();
    updateFavTimes();
    document.title = BASE_TITLE;
  }
  async function verify() {
    if (checking || failed) return;
    if (!window.Spring2027) { await Promise.resolve(); return pause(); }
    checking = true;
    try {
      const response = await fetch("data/index.status.json?check=" + Math.floor(Date.now() / 60000), {
        cache: "no-store", signal: AbortSignal.timeout(10000)
      });
      if (!response.ok) return pause();
      const stamp = await response.json();
      const start = Date.parse(stamp.checked), end = Date.parse(stamp.expires);
      if (stamp.ok !== true || !(start <= Date.now() + 300000 && end > Date.now() &&
          end > start && end - start <= 9 * 86400000) || !stamp.files ||
          (status && Object.keys(status.files).some(key => stamp.files[key] !== status.files[key]))) return pause();
      status = stamp;
    } catch { pause(); }
    finally { checking = false; }
  }
  const ready = verify();
  async function read(key, response) {
    const bytes = await response.arrayBuffer();
    await ready;
    if (!failed) {
      try {
        const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
        if (!useful() || Array.from(hash, b => b.toString(16).padStart(2, "0")).join("") !== status.files[key]) pause();
      } catch { pause(); }
    }
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  setInterval(() => { if (status && !useful()) pause(); }, 1000);
  setInterval(verify, 15 * 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) verify(); });
  addEventListener("pageshow", event => { if (event.persisted) verify(); });
  addEventListener("online", verify);
  return { useful, read };
})();

async function fetchJSON(url, key) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return key ? taipei.read(key, response) : response.json();
}
// ===== 多語系：/en/ /vi/ /id/ 由 build-pages.py 產生並內嵌該語言字典；中文頁沒有字典，直接用原文 =====
const LANG = (document.documentElement.lang || "zh").slice(0, 2);
const I18N = (window.I18N_DICT && window.I18N_DICT[LANG]) || {};
function t(zh, vars = {}) {
  const text = region ? zh.replaceAll("台北市", region.name).replaceAll("台北倒垃圾", region.title) : I18N[zh] || zh;
  return text.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
}
const ROMAN = { "中正區": "Zhongzheng", "大同區": "Datong", "中山區": "Zhongshan", "松山區": "Songshan", "大安區": "Da'an", "萬華區": "Wanhua", "信義區": "Xinyi", "士林區": "Shilin", "北投區": "Beitou", "內湖區": "Neihu", "南港區": "Nangang", "文山區": "Wenshan" };
const ICONS = {"calendar": "<rect x=\"3\" y=\"4.5\" width=\"18\" height=\"16\" rx=\"2.5\"/><path d=\"M3 9.5h18M8 2.5v4M16 2.5v4M12 12.5v5M9.5 15h5\"/>", "gcal": "<rect x=\"3\" y=\"4.5\" width=\"18\" height=\"16\" rx=\"2.5\"/><path d=\"M3 9.5h18M8 2.5v4M16 2.5v4\"/><path d=\"M8 14h2M14 14h2M8 17h2\"/>", "star": "<path d=\"M12 3.2l2.7 5.5 6 .9-4.35 4.2 1 6L12 17l-5.35 2.8 1-6L3.3 9.6l6-.9z\"/>", "star-fill": "<path fill=\"currentColor\" d=\"M12 3.2l2.7 5.5 6 .9-4.35 4.2 1 6L12 17l-5.35 2.8 1-6L3.3 9.6l6-.9z\"/>", "nav": "<path d=\"M3.5 11L20.5 3.5 13 20.5l-2-7.5z\"/>", "share": "<circle cx=\"18\" cy=\"5.5\" r=\"2.5\"/><circle cx=\"6\" cy=\"12\" r=\"2.5\"/><circle cx=\"18\" cy=\"18.5\" r=\"2.5\"/><path d=\"M8.2 10.8l7.6-4.1M8.2 13.2l7.6 4.1\"/>", "bell": "<path d=\"M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z\"/><path d=\"M10 20.5a2 2 0 0 0 4 0\"/>", "bell-off": "<path d=\"M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z\"/><path d=\"M10 20.5a2 2 0 0 0 4 0M3.5 3.5l17 17\"/>", "sliders": "<path d=\"M4 6.5h9M17 6.5h3M4 12h3M11 12h9M4 17.5h11M19 17.5h1\"/><circle cx=\"15\" cy=\"6.5\" r=\"2\"/><circle cx=\"9\" cy=\"12\" r=\"2\"/><circle cx=\"17\" cy=\"17.5\" r=\"2\"/>", "locate": "<circle cx=\"12\" cy=\"12\" r=\"7\"/><circle cx=\"12\" cy=\"12\" r=\"2.5\" fill=\"currentColor\"/><path d=\"M12 2v3M12 19v3M2 12h3M19 12h3\"/>", "pin": "<path d=\"M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z\"/><circle cx=\"12\" cy=\"10\" r=\"2.3\"/>", "trash": "<path d=\"M4 7h16M9.5 7V4.5h5V7M6 7l1 13h10l1-13M10 11v5M14 11v5\"/>", "recycle": "<path d=\"M19.5 12a7.5 7.5 0 0 1-13.4 4.6M4.5 12a7.5 7.5 0 0 1 13.4-4.6\"/><path d=\"M18.4 3.5v4.3h-4.3M5.6 20.5v-4.3h4.3\"/>", "leaf": "<path d=\"M5 19.5C5 11 10 5 20 4.5c0 10-6 15-14 15\"/><path d=\"M5 19.5c3-4.5 6.5-7.5 10.5-9.5\"/>", "pencil": "<path d=\"M15.5 4.5l4 4L8 20H4v-4z\"/><path d=\"M13 7l4 4\"/>", "x": "<path d=\"M6 6l12 12M18 6L6 18\"/>", "offline": "<path d=\"M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 4.5-2.6M14.6 10.5A10 10 0 0 1 19 13M2 9.5a15 15 0 0 1 4.3-2.8M10.5 5.1A15 15 0 0 1 22 9.5\"/><path d=\"M12 20h.01\"/>", "alert": "<path d=\"M12 3.5l9.5 16.5h-19z\"/><path d=\"M12 10v4.5M12 17.5h.01\"/>", "install": "<rect x=\"6\" y=\"2.5\" width=\"12\" height=\"19\" rx=\"2.5\"/><path d=\"M12 7.5v6M9.5 11l2.5 2.5 2.5-2.5M10.5 18.5h3\"/>", "truck": "<path d=\"M2.5 6.5h11v10h-11zM13.5 9.5h4.2l3.3 3.8v3.2h-7.5\"/><circle cx=\"7\" cy=\"17.5\" r=\"2\" fill=\"#fff\"/><circle cx=\"17\" cy=\"17.5\" r=\"2\" fill=\"#fff\"/>", "github": "<path fill=\"currentColor\" stroke=\"none\" d=\"M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56v-2c-3.2.7-3.87-1.37-3.87-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.18-3.1-.12-.29-.51-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.59.23 2.76.11 3.05.74.81 1.18 1.84 1.18 3.1 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z\"/>", "facebook": "<path fill=\"currentColor\" stroke=\"none\" d=\"M14 8h3V4.5h-3c-2.5 0-4 1.6-4 4.1V11H7.5v3.5H10V21h3.5v-6.5h3l.5-3.5h-3.5V9c0-.6.4-1 1-1z\"/>", "line": "<path d=\"M12 3.5c5 0 9 3.2 9 7.2 0 3.6-3.4 6.6-7.9 7.1l-3.6 2.7v-2.8C5.6 17 3 14.1 3 10.7c0-4 4-7.2 9-7.2z\"/><path d=\"M8 9v3.5h2M12.5 9v3.5M15 12.5V9l2.5 3.5V9\"/>", "threads": "<circle cx=\"12\" cy=\"12\" r=\"3.5\"/><path d=\"M15.5 12v1.5a2.5 2.5 0 0 0 5 0V12a8.5 8.5 0 1 0-3.4 6.8\"/>", "xlogo": "<path d=\"M4 4h4.5L20 20h-4.5zM19.5 4l-6.4 7.1M4.5 20l6.4-7.1\"/>"};
const icon = (name, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;
const cityLabel = name => LANG === "zh" || !ROMAN[name] ? name : `${ROMAN[name]} ${name}`;
let loadVersion = 0;
const WD = I18N.__wd || ["日","一","二","三","四","五","六"];
const ICS_DAY = ["SU","MO","TU","WE","TH","FR","SA"];
const TYPES = [
  { id: "g", idx: 5, label: t("垃圾"), emoji: "🗑️", cls: "g", icon: "trash" },
  { id: "r", idx: 6, label: t("資源回收"), emoji: "♻️", cls: "r", icon: "recycle" },
  { id: "f", idx: 7, label: t("廚餘"), emoji: "🥬", cls: "f", icon: "leaf" }
];
// 僅舊快取或缺少離站時間的班次使用寬限。
const GRACE_MS = 15 * 60000;
const SOON_MS = 10 * 60000;
let cityNames = [], cityData = null, selStop = null, selectedData = null;
const BASE_TITLE = document.title;
const DEFAULT_STATUS = t("可直接搜尋全台北市，不必先選行政區。");

const $ = id => document.getElementById(id);
const picker = $("cityDialog");
$("cityPicker").dataset.cta = $("cityTitle").textContent;
$("cityPicker").setAttribute("aria-label", $("cityPicker").textContent.trim() + " · " + $("cityTitle").textContent);
$("cityPicker").onclick = () => picker.showModal();
picker.addEventListener("click", event => {
  if (event.target === picker || event.target.closest("a")) picker.close();
});
let emptyDetail = $("detail").innerHTML;
const tpeNow = () => new Date(Date.now() + 8 * 3600000);
const spring = window.Spring2027;
const citySlug = region?.slug || "";
const serviceException = region ? region.serviceException : date => spring?.exception("", date);
const exceptionDays = region ? region.exceptionDays : spring?.days("") || [];

// ===== App 內建瀏覽器（LINE／FB／IG）常擋檔案下載 =====
const UA = navigator.userAgent;
const IN_APP = /\bLine\//i.test(UA) ? "line" : /FBAN|FBAV|FB_IAB|Instagram|MicroMessenger/i.test(UA) ? "app" : "";
function externalUrl() {
  const u = new URL(location.href);
  u.searchParams.set("openExternalBrowser", "1");
  return u.href;
}

// ===== 分享網站 =====
function shareSite(to) {
  const url = encodeURIComponent(location.href.split("#")[0].split("?")[0]);
  const text = encodeURIComponent(t("🚛 台北市垃圾車倒數：查你家垃圾車幾點到，還能加進手機日曆提醒！（sectools.tw 生活小工具）"));
  const links = {
    fb: `https://www.facebook.com/sharer/sharer.php?u=${url}`,
    line: `https://social-plugins.line.me/lineit/share?url=${url}&text=${text}`,
    threads: `https://www.threads.net/intent/post?text=${text}%0A${url}`,
    x: `https://twitter.com/intent/tweet?text=${text}&url=${url}`
  };
  window.open(links[to], "_blank", "width=600,height=550,noopener,noreferrer");
}

// ===== 安裝成 App（PWA）＋離線快取 =====
if ("serviceWorker" in navigator && location.protocol === "https:") {
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
let installEvent = null;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvent = e; $("installBtn").hidden = false; });
const isIOS = /iP(hone|ad|od)/.test(UA) && !matchMedia("(display-mode: standalone)").matches && !navigator.standalone;
if (isIOS && !region) $("installBtn").hidden = false;
$("installBtn").onclick = async () => {
  if (installEvent) { installEvent.prompt(); await installEvent.userChoice.catch(() => {}); installEvent = null; $("installBtn").hidden = true; }
  else alert(t("iPhone／iPad：點 Safari 下方的「分享」按鈕 ⬆️，再選「加入主畫面」，就能像 App 一樣一鍵打開。"));
};
addEventListener("appinstalled", () => { $("installBtn").hidden = true; });

// 新北快查以相同規則辨識輸入的行政區。
const { normalize } = window.TrashAddress;

// ===== 行政區資料（快取，定位與收藏共用）=====
const cityCache = new Map(), loadedCities = new Map(), failedCities = new Map();
// Some cities publish different weekday schedules with the same stop, vehicle and time.
const stopKey = s => region ? region.stopKey(s) : s[0] + "|" + s[2] + "|" + s[8];
function findSavedStop(data, key) {
  const exact = data.stops.find(stop => stopKey(stop) === key);
  if (exact || region) return exact;
  // 表定時間更新時，只在相同地點與車次有唯一對應的情況下沿用舊連結。
  const old = /^(.*)\|\d{2}:\d{2}\|(.*)$/.exec(key);
  if (!old) return;
  const matches = data.stops.filter(stop => stop[0] === old[1] && stop[8] === old[2]);
  if (matches.length === 1) return matches[0];
}
function stopDistance(s, lat, lon) {
  const dx = (s[3] - lon) * 111320 * Math.cos(lat * Math.PI / 180);
  const dy = (s[4] - lat) * 110600;
  return Math.hypot(dx, dy);
}
// 同名地點可能分屬不同里，甚至相距一公里。只容許同里、同址各班之間 10 公尺內的定位誤差。
function groupLocations(stops) {
  const candidates = new Map(), groupOf = new Map(), groups = [];
  for (const s of stops) {
    if (!candidates.has(s[0])) candidates.set(s[0], []);
    const sites = candidates.get(s[0]);
    let group = sites.find(list => list[0][1] === s[1] && list.every(other =>
      stopDistance(s, other[4], other[3]) <= 10));
    if (!group) {
      group = [];
      sites.push(group);
      groups.push(group);
    }
    group.push(s);
    groupOf.set(s, group);
  }
  for (const group of groups) group.sort((a, b) => a[2].localeCompare(b[2]));
  return { groups, groupOf };
}
function getCity(city) {
  if (!cityCache.has(city)) {
    failedCities.delete(city);
    const request = region ? Promise.resolve({ stops: region.districts.get(city) }) : fetchJSON(`data/${encodeURIComponent(city)}.json`, city);
    const promise = request.then(data => {
      if (!Array.isArray(data.stops)) throw new Error("資料格式錯誤");
      for (const s of data.stops) {
        s.k = TrashAddress.forStop(region?.name || "台北市", city, s);
      }
      const prepared = { city, stops: data.stops, ...groupLocations(data.stops) };
      loadedCities.set(city, prepared);
      return prepared;
    });
    promise.catch(() => {
      cityCache.delete(city);
      failedCities.set(city, Date.now());
    });
    cityCache.set(city, promise);
  }
  return cityCache.get(city);
}
// 保留搜尋順序以及同一清運點的其他時段。
function groupStops(list, data) {
  return [...new Set(list.map(s => data.groupOf.get(s)))];
}

function parseHash() {
  try {
    const h = decodeURIComponent(location.hash.slice(1));
    if (!h) return null;
    const [city, village, ...parts] = h.split("~");
    const stopKey = parts.join("~");
    return city ? { city, village, stopKey } : null;
  } catch { return null; }
}

async function init() {
  const idx = region ? await region.load() : await fetchJSON("data/index.json", "index");
  renderedDay = "";
  updateGreeting();
  $("updated").textContent = region ? (region.direct ? "班表檢查日 " : "班表整理日 ") + idx.updated : t("資料更新日：{date}・共 {n} 班｜", { date: idx.updated, n: idx.total.toLocaleString() });
  cityNames = idx.cities.map(c => c.name);
  if (region) {
    if (canLocate) {
      for (const option of Array.from($("walkType").options)) {
        const index = Number(option.value);
        if (![...region.districts.values()].some(stops => stops.some(s => s[index].includes("1")))) option.remove();
      }
    }
    for (const name of cityNames) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.district = button.textContent = name;
      $("districtChoices").appendChild(button);
    }
    emptyDetail = $("detail").innerHTML;
    if (![...region.districts.values()].some(stops => stops.some(s => s[1]))) {
      $("village").parentElement.hidden = true;
      document.querySelector(".filters").classList.add("district-only");
    }
  }
  $("q").disabled = false;
  const citySel = $("city");
  citySel.innerHTML = `<option value="">${esc(t("請選擇"))}</option>` +
    idx.cities.map(c => `<option value="${esc(c.name)}">${esc(cityLabel(c.name))}${esc(t("（{n} 班）", { n: c.n.toLocaleString() }))}</option>`).join("");
  renderFavs();
  $("mapToggle").disabled = false;
  if (canLocate && geoPolicyBlocked()) showPolicyMessage();
  const shared = parseHash();
  const map = canLocate && new URL(location.href).searchParams.get("map") === "1";
  const saved = shared || (!map && readJSON("tpe-trash", {}));
  citySel.onchange = () => {
    const query = selStop ? "" : $("q").value;
    resetSelection();
    loadCity(citySel.value, { query });
  };
  if (saved && cityNames.includes(saved.city)) {
    citySel.value = saved.city;
    await loadCity(saved.city, saved);
  }
  // Only navigate on an explicit link. Loading the last stop should never move the page.
  if (map) setMapOpen(true, false);
  else if (shared && selStop) showDetail();
  else if (shared && cityData) reveal($("lookup"));
  addEventListener("popstate", restoreView);
}

const narrow = () => matchMedia("(max-width: 760px)").matches;
function reveal(target, focus = null) {
  focus?.focus({ preventScroll: true });
  target.scrollIntoView({ block: "start", behavior: "instant" });
}
function showDetail() {
  if (window.TrashMap?.suspend()) {
    $("mapToggle").setAttribute("aria-expanded", "false");
    $("mapToggle").querySelector("span").textContent = t("回到地圖");
  }
  const panel = $("detail"), bounds = panel.getBoundingClientRect();
  if (narrow() || bounds.top < 0 || bounds.top + 320 > innerHeight) reveal(panel, panel);
  else panel.focus({ preventScroll: true });
}
function resetSelection() {
  // Starting another search while reading details must not reopen the previous map.
  if (window.TrashMap?.suspended()) setMapOpen(false, false);
  if (selStop) {
    selStop = selectedData = null;
    $("detail").innerHTML = emptyDetail;
    renderedDay = "";
    updateGreeting();
    document.title = BASE_TITLE;
    markSelected();
    window.TrashMap?.select(null);
  }
  originView = null;
  if (!location.hash && history.state?.view !== "detail") return;
  const url = new URL(location.href);
  url.hash = "";
  if (!$("stopMap").hidden) url.searchParams.set("map", "1");
  history.replaceState({ view: "browse", mapEntry: history.state?.mapEntry }, "", url);
}

// Keep the filter and scroll position in memory, without storing coordinates or a search term in the URL.
let originView = null;
function rememberOrigin(from) {
  originView = {
    from, city: cityData, village: $("village").value, top: $("stops").scrollTop,
    trigger: document.activeElement
  };
  if (history.state?.view !== "detail") history.replaceState({ ...history.state, view: "browse" }, "", location.href);
}
function returnToOrigin() {
  const from = originView?.from;
  if (originView) applyDistrict(originView.city, originView.village);
  if (from === "map" && !$("stopMap").hidden) {
    if (window.TrashMap?.resume()) {
      $("mapToggle").setAttribute("aria-expanded", "true");
      $("mapToggle").querySelector("span").textContent = t("收起地圖");
      return;
    }
    const pin = $("stopMap").querySelector(".map-picked") || $("stopMap").querySelector(".stop-map-stage");
    reveal($("stopMap"), pin);
    return;
  }
  if (from === "fav" && !$("favPanel").hidden) {
    const card = originView.trigger;
    const target = card?.isConnected && !card.hidden && card.matches(".fav-open,.fav-alternative,.fav-change button") ? card : $("favList").querySelector(".fav-open");
    if (target) { reveal(target, target); return; }
  }
  if (from === "walk" && !$("walkPanel").hidden) {
    const trigger = originView.trigger;
    reveal($("walkPanel"), trigger?.isConnected && trigger.closest("#walkResults") ? trigger : $("walkType"));
    return;
  }
  if (from === "next" && $("nextMatch")) {
    reveal($("resultsTop"), $("nextMatch"));
    return;
  }
  const list = $("stops"), row = list.querySelector(".stop-item.sel");
  if (!row && !list.children.length) { reveal($("lookup"), canLocate ? $("geoBtn") : $("q")); return; }
  if (originView) list.scrollTop = originView.top;
  if (row) {
    const r = row.getBoundingClientRect(), b = list.getBoundingClientRect();
    if (r.top < b.top || r.bottom > b.bottom) list.scrollTop += r.top - b.top - 8;
  }
  reveal($("resultsTop"), row || $("resultsTop"));
}
function backToResults() {
  if (history.state?.view === "detail" && originView) history.back();
  else returnToOrigin();
}
function restoreView(event) {
  if (event.state?.beforeMap) {
    if (!$("stopMap").hidden) setMapOpen(false, false);
    requestAnimationFrame(() => {
      if (resultRows.length) reveal($("resultsTop"), $("resultsTop"));
      else reveal($("lookup"), $("mapToggle"));
    });
    return;
  }
  if (event.state?.mapEntry && $("stopMap").hidden) {
    setMapOpen(true, false);
    return;
  }
  const h = parseHash();
  if (event.state?.view === "browse" && originView) {
    requestAnimationFrame(returnToOrigin);
    return;
  }
  if (h && cityNames.includes(h.city)) {
    const data = loadedCities.get(h.city);
    const s = data && h.stopKey && findSavedStop(data, h.stopKey);
    if (event.state?.view === "detail" && s) {
      selectStop(s, data);
      requestAnimationFrame(showDetail);
    } else {
      $("city").value = h.city;
      loadCity(h.city, h).then(() => {
        if (selStop) showDetail();
        else reveal($("lookup"));
      });
    }
  }
}

$("geoBtn").onclick = geoLocate;

// ===== 定位找最近清運點（跨行政區）=====
function showGeoMessage(message, openSite = false) {
  window.TrashMap?.message(message);
  const box = $("geoMessage");
  box.replaceChildren(); box.hidden = false;
  const text = document.createElement("p"); text.textContent = message; box.append(text);
  if (openSite) {
    const link = document.createElement("a");
    link.href = "https://tpe-trash-countdown.sectools.tw" + location.pathname + location.hash;
    link.target = "_blank"; link.rel = "noopener"; link.textContent = t("獨立開啟網站");
    box.append(link);
  }
  const manual = document.createElement("button");
  manual.type = "button"; manual.textContent = t("改用手動查詢");
  manual.onclick = () => { ($("q").disabled ? $("city") : $("q")).focus(); };
  const browse = document.createElement("button");
  browse.type = "button"; browse.textContent = t("在地圖上選位置");
  browse.onclick = () => setMapOpen(true);
  if (!geoPolicyBlocked()) box.append(browse);
  box.append(manual);
}
function showPolicyMessage() {
  setGeoLabel(t("用路名搜尋"));
  const embedded = window.self !== window.top;
  showGeoMessage(embedded
    ? t("目前的開啟環境禁止使用定位。可嘗試獨立開啟網站；若仍無法定位，請改用手動查詢。")
    : t("此頁的安全設定暫未開放定位。可在地圖上選位置，或直接輸入路名。"), embedded);
}
function geoPolicyBlocked() {
  const policy = document.permissionsPolicy || document.featurePolicy;
  return policy?.allowsFeature ? !policy.allowsFeature("geolocation") : false;
}
const GEO_LABEL = t("定位找附近");
const setGeoLabel = text => { $("geoBtn").querySelector("span").textContent = text; };
function resetGeoBtn() { setGeoLabel(geoPolicyBlocked() ? t("用路名搜尋") : GEO_LABEL); $("geoBtn").disabled = false; }
const fmtDist = d => d < 1000 ? Math.round(d) + " m" : (d / 1000).toFixed(1) + " km";
let geoVersion = 0;

function geoLocate() {
  if (!canLocate) return;
  if (geoPolicyBlocked()) { showPolicyMessage(); $("q").focus(); return; }
  if (!window.isSecureContext) { showGeoMessage(t("定位需要安全連線，請開啟正式網站後再試。"), true); return; }
  if (!navigator.geolocation) { showGeoMessage(t("此瀏覽器不支援定位，請改用行政區與路名查詢。")); return; }
  if (!cityNames.length) { showGeoMessage(t("資料還在載入，請稍候再試。")); return; }
  $("geoMessage").hidden = true;
  window.TrashMap?.message(t("正在取得位置…"));
  setGeoLabel(t("正在取得位置…"));
  $("geoBtn").disabled = true;
  const request = ++geoVersion;
  const version = loadVersion;
  navigator.geolocation.getCurrentPosition(async pos => {
    if (request !== geoVersion || version !== loadVersion) return;
    await findNearby([pos.coords.latitude, pos.coords.longitude], request, version, false, pos.coords.accuracy ?? Infinity);
  }, err => {
    if (request !== geoVersion || version !== loadVersion) return;
    resetGeoBtn();
    if (geoPolicyBlocked() || /permissions policy/i.test(err.message || "")) {
      showPolicyMessage();
    } else {
      const messages = {
        1: t("尚未取得定位權限。請在瀏覽器的網站設定中允許位置存取；若在 App 內開啟，也可改用外部瀏覽器。"),
        2: t("目前無法取得位置。請確認裝置已開啟定位服務，或改用路名搜尋。"),
        3: t("取得位置逾時。請確認定位服務與網路連線後再試，或改用手動查詢。")
      };
      showGeoMessage(messages[err.code] || t("暫時無法定位，請稍後再試，或改用行政區與路名查詢。"), err.code === 1);
    }
  }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
}

async function findNearby([la, lo], request, version, fromMap, accuracy = 0) {
  searchVersion++;
  $("geoMessage").hidden = true;
  $("geoBtn").disabled = true;
  setGeoLabel(t("正在找附近的清運點…"));
  window.TrashMap?.message(t("正在找附近的清運點…"));
  const results = await Promise.allSettled(cityNames.map(getCity));
  if (request !== geoVersion || version !== loadVersion) return;
  const cities = results.filter(r => r.status === "fulfilled").map(r => r.value);
  if (!cities.length) { resetGeoBtn(); showGeoMessage(t("資料載入失敗，請檢查網路後再試。")); return; }
  const distances = cities.flatMap(data => data.groups.map(group => ({
    data, group, d: Math.min(...group.map(s => s[3] > 0 && s[4] > 0 ? stopDistance(s, la, lo) : Infinity))
  }))).filter(row => Number.isFinite(row.d)).sort((a, b) => a.d - b.d);
  const nearest = distances.slice(0, 20);
  // 離台北清運點有點遠時，順便看看新北的清運點是不是更近（姊妹站資料允許跨網域讀取）
  let ntpc = null;
  if (!region && nearest[0] && nearest[0].d > 400) {
    setGeoLabel(t("正在確認你在台北市還是新北市…"));
    ntpc = await nearestNtpc(la, lo).catch(() => null);
    if (request !== geoVersion || version !== loadVersion) return;
  }
  resetGeoBtn();
  const inNtpc = !!ntpc && ntpc.d < nearest[0].d;
  // 自動帶入最近清運點的行政區與里別（清單仍顯示最近 20 個地點）
  $("q").value = "";
  resetSelection();
  const first = nearest[0];
  if (first) {
    $("city").value = first.data.city;
    await loadCity(first.data.city, { village: first.group[0][1] }, true);
    if (request !== geoVersion || loadVersion !== version + 1) return;
  }
  $("status").textContent = fromMap
    ? t("地圖中心附近的 {n} 個清運點（直線距離）", { n: nearest.length })
    : t("離你最近的 {n} 個清運點（直線距離）", { n: nearest.length });
  if (inNtpc) showNtpcSuggestion(ntpc);
  else if (nearest[0] && nearest[0].d > 5000) {
    showGeoMessage(t("最近的清運點在 {d} 外，你可能不在台北市。可改用行政區與路名查詢。", { d: fmtDist(nearest[0].d) }));
  }
  $("sortNext").checked = false;
  resultWindow = "all";
  const walkable = !inNtpc && accuracy <= 100 ? distances.filter(row => row.d <= 800) : [];
  // Keep the short list on the home page. The map can pan across all the
  // already-loaded districts without repeating a location or network request.
  setResultRows(nearest, "", { center: [la, lo], located: !fromMap, walkable, mappable: distances,
    missing: missingDistricts(results) });
  if ($("stopMap").hidden) {
    if (!$("geoMessage").hidden) reveal($("geoMessage"));
    else if (narrow() || $("resultsTop").getBoundingClientRect().bottom + 150 > innerHeight) reveal($("resultsTop"));
  }
}

// 地圖只在使用者開啟時載入。街道圖磚由瀏覽器依可見範圍請求，定位座標不寫入網址或儲存空間。
let mapAssets, mapCenter = null, mapVersion = 0, mapLocated = false;
function mapFile(path) {
  return new Promise((resolve, reject) => {
    const css = path.split("?")[0].endsWith(".css");
    const el = document.createElement(css ? "link" : "script");
    if (css) { el.rel = "stylesheet"; el.href = path; } else el.src = path;
    el.onload = resolve;
    el.onerror = () => { el.remove(); reject(new Error(path)); };
    document.head.append(el);
  });
}
function loadMapAssets() {
  if (!mapAssets) mapAssets = Promise.all([
    mapFile("assets/map.css?v=83216eaa4e34"), mapFile("assets/map.js?v=5bc84a9a73ca"),
    mapFile("assets/streets.js?v=c7ff5ea81ee8").then(() => TrashStreets.load())
  ]).catch(error => { mapAssets = null; throw error; });
  return mapAssets;
}
async function updateStopMap() {
  const version = ++mapVersion, container = $("stopMap");
  if (!window.TrashMap) container.textContent = t("載入中…");
  try {
    const all = !$("city").value && !$("q").value.trim() && !resultRows.length;
    const [_, results] = await Promise.all([loadMapAssets(), all ? Promise.allSettled(cityNames.map(getCity)) : []]);
    if (version !== mapVersion || (region && !region.useful())) return;
    const rows = all ? results.filter(r => r.status === "fulfilled")
      .flatMap(({ value: data }) => data.groups.map(group => ({ data, group }))) : mapRows;
    if (all && !rows.length) throw new Error("offline");
    window.TrashMap.show({
      container, rows, center: mapCenter, located: mapLocated, regionName: region?.name, lang: LANG, selectedStop: selStop,
      now: tpeNow, getRun: mapRun, getLater: laterStop, valid: (region || taipei).useful,
      distance: (stop, origin) => {
        const meters = stopDistance(stop, ...origin);
        return fmtDist(meters) + (origin === mapCenter && walkRows.length && meters <= 800
          ? " · " + t("步行約 {m} 分鐘", { m: walkMinutes(meters) }) : "");
      },
      onSelect: ({ data }, stop) => openResult(data, stop, "map"),
      onLocate: geoPolicyBlocked() ? null : geoLocate,
      geoNote: [all ? missingDistricts(results) : $("partialResults").textContent,
        mapCenter && !$("geoMessage").hidden ? $("geoMessage").querySelector("p")?.textContent : ""].filter(Boolean).join(" "),
      onNearby: point => findNearby(point, ++geoVersion, loadVersion, true),
      onClose: () => {
        setMapOpen(false);
        if (resultRows.length) reveal($("resultsTop"), $("resultsTop"));
        else reveal($("lookup"), $("mapToggle"));
      }
    });
  } catch {
    if (version !== mapVersion) return;
    window.TrashMap?.hide();
    const retry = document.createElement("button");
    retry.className = "btn map"; retry.textContent = t("重新載入"); retry.onclick = updateStopMap;
    container.replaceChildren(t("地圖暫時無法載入，可先用下方清單。"), retry);
  }
}
function setMapOpen(open, navigate = true) {
  if (!canLocate) return;
  // Opening the map adds one entry. An external map link must close in place.
  if (navigate && open === $("stopMap").hidden) {
    const url = new URL(location.href);
    if (open) {
      url.searchParams.set("map", "1");
      history.replaceState({ ...history.state, beforeMap: true }, "", location.href);
      history.pushState({ view: "browse", mapEntry: true }, "", url);
    } else if (history.state?.mapEntry) {
      history.back();
    } else {
      url.searchParams.delete("map");
      history.replaceState({ view: "browse" }, "", url);
    }
  }
  $("mapToggle").setAttribute("aria-expanded", String(open));
  $("mapToggle").querySelector("span").textContent = open ? t("收起地圖") : t("清運點地圖");
  $("stopMap").hidden = !open;
  if ($("returnLabel")) $("returnLabel").textContent = returnLabel();
  if (!open) {
    mapVersion++;
    geoVersion++;
    resetGeoBtn();
    window.TrashMap?.hide();
    return;
  }
  const ready = updateStopMap();
  const request = mapVersion;
  const before = scrollY;
  ready.then(() => {
    if ($("stopMap").hidden || request !== mapVersion || Math.abs(scrollY - before) > 50) return;
    if (!$("stopMap").querySelector("dialog[open]")) reveal($("stopMap"));
  });
}
$("mapToggle").onclick = () => {
  if (window.TrashMap?.suspended()) return backToResults();
  setMapOpen($("stopMap").hidden);
};

// ===== 人在新北市時，改到本站的新北市頁（全台都在本站，不跳出去）=====
// NTPC_SITE 仍供「新北快查」（assets/ntpc.js）使用
const NTPC_SITE = "https://ntpc-trash-countdown.sectools.tw";
async function nearestNtpc(la, lo) {
  const dist = (x, y) => Math.hypot((x - lo) * 111320 * Math.cos(la * Math.PI / 180), (y - la) * 110600);
  const stamp = await fetchJSON("data/tw/new-taipei.status.json");
  const data = await fetchJSON("data/tw/new-taipei.json?v=" + String(stamp.version || "").slice(0, 16));
  let best = null;
  for (const s of data.stops) {
    // [地址, 行政區, 時間, 經度, 緯度, 垃圾, 回收, 廚餘, 路線, 離站, 里別, 編號]
    if (!(s[3] > 0 && s[4] > 0)) continue;
    const d = dist(s[3], s[4]);
    if (!best || d < best.d) best = { d, s, city: s[1] };
  }
  return best;
}
// 與新北市頁 app.js 的 stopKey（region 版本）相同，確保深連結能直接開到這個清運點
const ntpcStopKey = s => [s[0], s[2], s[8], s[10], s[5], s[6], s[7], s[9], s[3], s[4]].join("|");
function showNtpcSuggestion(n) {
  const box = $("geoMessage");
  box.replaceChildren(); box.hidden = false;
  const text = document.createElement("p");
  text.textContent = t("新北市{city}的「{addr}」距離查詢位置 {d}，比台北的清運點更近。", { city: n.city, addr: n.s[0], d: fmtDist(n.d) });
  const jump = document.createElement("a");
  jump.className = "jump";
  jump.href = "new-taipei/#" + encodeURIComponent(`${n.city}~${n.s[10] || ""}~${ntpcStopKey(n.s)}`);
  jump.textContent = t("到新北市頁查看這個清運點");
  const stay = document.createElement("button");
  stay.type = "button"; stay.textContent = t("繼續看台北的清運點");
  stay.onclick = () => { box.hidden = true; reveal($("resultsTop"), $("resultsTop")); };
  box.append(text, jump, stay);
}

function openResult(data, stop, from = "list") {
  rememberOrigin(from);
  if (cityData !== data) applyDistrict(data, "");
  selectStop(stop, data, history.state?.view !== "detail");
  showDetail();
}
function nextGroupRun(group, now, scheduledOnly = false) {
  let stop = group[0], at = null;
  for (const s of group) {
    // Don't count the grace period for a stop without a confirmed departure as time left to get there.
    const next = nextOccur(s, null, scheduledOnly ? dwellMs(s) : pickupWindow(s), now);
    if (next && (!at || next < at)) { stop = s; at = next; }
  }
  return { stop, at };
}

// Map labels and detail links must refer to the same run, even at a multi-run stop.
function mapRun(row, now, preferred) {
  const chosen = preferred && nextOccur(preferred, null, pickupWindow(preferred), now);
  const { stop, at } = chosen ? { stop: preferred, at: chosen } : nextGroupRun(row.group, now);
  const clock = scheduleClock(stop);
  if (!at) return { stop, label: hasUnconfirmedSchedule(stop)
    ? t("收運項目待確認") + " · " + scheduleRange(stop) : t("目前無收運資訊") };
  const active = at <= now && dwellMs(stop) > 0;
  const minutes = active ? 0 : at > now ? Math.ceil((at - now) / 60000) : null;
  const day = dayLabel(at, now), range = scheduleRange(stop);
  return {
    stop, at, clock, minutes, active, today: dayNum(at) === dayNum(now),
    day, range, label: day + " " + range,
    countdown: active ? t("表定停靠中") : minutes ? shortCountdown(at - now) : ""
  };
}

// Check the entire district, not just the search hits. Never infer a vehicle from
// nearby coordinates or compare a 24:xx run against a different service day.
function laterStop({ data }, run, now) {
  if (!run.at || hasUnconfirmedSchedule(run.stop)) return null;
  const s = run.stop, origin = data.groupOf.get(s);
  const offset = minuteOfService(s[2]);
  const weekday = (run.at.getUTCDay() + 7 - Number(crossesMidnight(s))) % 7;
  const available = TYPES.filter(type => s[type.idx][weekday] === "1");
  const compatible = candidate => available.every(type => candidate[type.idx][weekday] === "1");
  let following = null, adjacent = null, best = Infinity, ambiguous = false;
  for (const candidate of data.stops) {
    if (candidate === s || candidate[2] <= s[2]) continue;
    const gap = minuteOfService(candidate[2]) - offset;
    if (gap > 60 || !TYPES.some(type => candidate[type.idx][weekday] === "1") || candidate[10]) continue;
    if (s[8] && candidate[8] === s[8]) {
      if (!following || candidate[2] < following[2]) { following = candidate; ambiguous = false; }
      else if (candidate[2] === following[2] && data.groupOf.get(candidate) !== data.groupOf.get(following)) ambiguous = true;
    }
    if (data.groupOf.get(candidate) === origin || !(candidate[3] > 0 && candidate[4] > 0) || !compatible(candidate)) continue;
    const meters = stopDistance(candidate, s[4], s[3]);
    if (meters <= 1000 && meters < best) { adjacent = candidate; best = meters; }
  }
  const same = !ambiguous && following && compatible(following) && following[3] > 0 && following[4] > 0 &&
    data.groupOf.get(following) !== origin && stopDistance(following, s[4], s[3]) <= 1200;
  const stop = same ? following : adjacent;
  if (!stop) return null;
  const row = { data, group: data.groupOf.get(stop) };
  const next = mapRun(row, now, stop);
  if (!next.at || next.at <= run.at || next.at - run.at > 3600000) return null;
  return { row, run: next, kind: same ? (!region && /第\d+車/.test(s[8]) ? "vehicle" : "route") : "nearby" };
}

// ===== 常用清運點（⭐ 收藏多個，可命名，直接顯示倒數）=====
let favs = [];
const getFavs = () => {
  const value = readJSON("tpe-trash-favs", []);
  return Array.isArray(value) ? value.filter(f => f && [f.city, f.village, f.name, f.stopKey].every(v => typeof v === "string")
    && (f.label === undefined || typeof f.label === "string")) : [];
};
const saveFavs = list => storage.setItem("tpe-trash-favs", JSON.stringify(list));
const isFav = s => favs.some(f => f.city === selectedData?.city && findSavedStop(selectedData, f.stopKey) === s);
function renderFavs() {
  favs = getFavs();
  $("favPanel").hidden = !favs.length;
  document.body.classList.toggle("has-favs", favs.length > 0);
  $("favList").innerHTML = favs.map((f, i) => `
    <div class="fav-item" data-i="${i}">
      <button type="button" class="fav-open" data-i="${i}">
        <span class="fav-name">${esc(f.label || f.name.replace(/^臺北市/, ""))}</span>
        <span class="fav-addr">${f.label ? esc(f.name.replace(/^臺北市/, "")) : esc(cityLabel(f.city)) + esc(f.village)}</span>
        <span class="fav-when"><span><span class="fav-day">　</span><span class="fav-time">--:--</span></span><span class="fav-next" data-i="${i}">${esc(t("載入中…"))}</span></span>
      </button>
      <button type="button" class="fav-alternative" hidden></button>
      <div class="fav-change" hidden></div>
      <span class="fav-acts">
        <button type="button" class="fav-act" data-rename="${i}" title="${esc(t("重新命名"))}" aria-label="${esc(t("重新命名 {name}", { name: f.label || f.name }))}">${icon("pencil")}</button>
        <button type="button" class="fav-act" data-x="${i}" title="${esc(t("移除"))}" aria-label="${esc(t("移除此常用清運點"))}">${icon("x")}</button>
      </span>
    </div>`).join("");
  $("favList").querySelectorAll(".fav-open").forEach(el => {
    el.onclick = async () => {
      const f = favs[+el.dataset.i];
      if (!cityNames.includes(f.city)) return toast(t("已不在最新資料中"));
      const version = loadVersion;
      const data = await getCity(f.city).catch(() => null);
      updateFavTimes();
      if (!data) { toast(t("資料載入失敗，請檢查網路後重試。")); return; }
      if (version !== loadVersion) return;
      const stop = findSavedStop(data, f.stopKey);
      if (!stop) { toast(t("已不在最新資料中")); return; }
      openResult(data, stop, "fav");
    };
  });
  $("favList").querySelectorAll("[data-rename]").forEach(el => {
    el.onclick = () => {
      const list = getFavs(), f = list[+el.dataset.rename];
      if (!f) return;
      const name = prompt(t("幫這個地點取個名字（例如：家、公司、爸媽家）"), f.label || "");
      if (name === null) return;
      if (name.trim()) f.label = name.trim().slice(0, 20); else delete f.label;
      saveFavs(list); renderFavs();
    };
  });
  $("favList").querySelectorAll("[data-x]").forEach(el => {
    el.onclick = () => {
      const list = getFavs(); list.splice(+el.dataset.x, 1);
      saveFavs(list); renderFavs();
      syncActions();
    };
  });
  for (const city of new Set(favs.map(f => f.city))) {
    if (!loadedCities.has(city) && cityNames.includes(city)) getCity(city).then(updateFavTimes, updateFavTimes);
  }
  updateFavTimes();
}
// Compare a saved identity once per load. A matching route alone never replaces a saved address.
function checkFavorite(card, saved, data, current) {
  const box = card.querySelector(".fav-change");
  if (!(region || taipei).useful()) { box.hidden = true; return; }
  if (box.dataset.checked) return;
  box.dataset.checked = "1";
  if (current && stopKey(current) === saved.stopKey) return;
  const [address, oldTime, route] = saved.stopKey.split("|");
  if (!route || !/^\d\d:\d\d$/.test(oldTime)) return;
  const sameRun = data.stops.filter(s => s[8] === route && s[1] === saved.village);
  const samePlace = sameRun.filter(s => s[0] === address);
  const moved = !samePlace.length;
  if (moved && (!saved.village || data.stops.some(s => s[0] === address))) return;
  const candidates = moved ? sameRun.filter(s => s[2] === oldTime) : samePlace;
  if (candidates.length !== 1) return;
  const [candidate] = candidates;
  if (hasUnconfirmedSchedule(candidate) || (!moved && oldTime === candidate[2])) return;
  const message = document.createElement("p");
  message.textContent = moved
    ? t("原站已不在班表。同路線、同時段有另一站，請確認地點。") + " " + candidate[0]
    : t("這班原訂 {old}，現改為 {time}。已匯入的日曆請另外更新。", { old: oldTime, time: candidate[2] });
  const review = document.createElement("button");
  review.type = "button";
  review.textContent = t("查看班次");
  review.onclick = () => {
    if (!hasUnconfirmedSchedule(candidate)) openResult(data, candidate, "fav");
  };
  box.replaceChildren(message, review);
  box.hidden = false;
}
// Offer an earlier run at this exact stop, without changing the saved time or its reminder.
function earlierToday(data, stop, selected, now) {
  const group = data.groupOf.get(stop);
  if (!selected || group.length < 2 || selected.active) return null;
  const run = nextGroupRun(group, now, true);
  if (!run.at || run.stop === stop || dayNum(run.at) !== dayNum(now) ||
      (!selected.passed && run.at >= selected.t)) return null;
  return run;
}
function updateFavoriteAlternative(button, data, stop, n, now) {
  const other = stop && earlierToday(data, stop, n, now);
  button.hidden = !other;
  if (!other) { button.onclick = null; return; }
  const when = other.at <= now ? t("同站表定停靠中") : t("同站今天還有");
  const text = when + " " + scheduleRange(other.stop) + " · " + runItems(other.stop, other.at).join(t("、"));
  // After a suspended tab wakes up, the same label may describe a different service date.
  const at = String(+other.at);
  if (button.dataset.at === at && button.textContent === text && button.onclick) return;
  button.dataset.at = at;
  button.textContent = text;
  button.onclick = () => {
    const current = tpeNow();
    const latest = earlierToday(data, stop, describeNext(stop, current), current);
    if (latest?.stop !== other.stop || +latest.at !== +other.at) {
      updateFavTimes();
      return toast(t("班次已更新，請重新選擇。"));
    }
    openResult(data, other.stop, "fav");
  };
}
function updateFavTimes() {
  const now = tpeNow();
  const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  $("favList").querySelectorAll(".fav-item").forEach(card => {
    const f = favs[+card.dataset.i], data = f && loadedCities.get(f.city);
    let day = "　", time = "--:--", next = t("載入中…"), soon = false;
    if (!cityNames.includes(f.city)) next = t("已不在最新資料中");
    else if (failedCities.has(f.city)) next = t("載入失敗，點此重試");
    else if (data) {
      const s = findSavedStop(data, f.stopKey);
      checkFavorite(card, f, data, s);
      const n = s && describeNext(s, now);
      updateFavoriteAlternative(card.querySelector(".fav-alternative"), data, s, n, now);
      if (!s) next = t("已不在最新資料中");
      else {
        time = scheduleRange(s);
        if (hasUnconfirmedSchedule(s)) next = t("收運項目待確認");
        else if (!n) next = t("目前無收運資訊");
        else {
          day = dayLabel(n.t);
          next = n.active ? t("表定停靠中") : n.passed ? t("已過 {m} 分・可能還在路上", { m: n.passedMin }) : shortCountdown(n.diff);
          soon = n.soon;
        }
      }
    }
    set(card.querySelector(".fav-day"), day);
    set(card.querySelector(".fav-time"), time);
    set(card.querySelector(".fav-next"), next);
    card.classList.toggle("soon", soon);
  });
}
function toggleFav() {
  const list = getFavs();
  const key = stopKey(selStop);
  const i = list.findIndex(f => f.city === selectedData.city && findSavedStop(selectedData, f.stopKey) === selStop);
  if (i >= 0) { list.splice(i, 1); toast(t("已從常用移除")); }
  else { list.push({ city: selectedData.city, village: selStop[1], name: selStop[0], stopKey: key }); toast(t("收好了！之後打開網站，第一眼就會看到它 ⭐")); }
  saveFavs(list);
  keepPosition($("saveStop"), () => { renderFavs(); syncActions(); });
}

async function loadCity(city, saved = {}, keepList = false) {
  const version = ++loadVersion;
  searchVersion++;
  cityData = null;
  if (selStop) resetSelection();
  if (!keepList) {
    setResultRows([]);
    $("geoMessage").hidden = true;
    if (canLocate && geoPolicyBlocked()) showPolicyMessage();
  }
  resetGeoBtn();
  document.title = BASE_TITLE;
  $("village").disabled = true; $("q").disabled = !!city;
  if (!keepList) { $("q").value = saved.query || ""; syncControls(); }
  $("village").innerHTML = `<option value="">${esc(t("先選行政區"))}</option>`;
  if (!keepList) $("status").textContent = city ? t("正在載入清運點…") : DEFAULT_STATUS;
  if (!city) {
    const terms = searchTerms();
    return terms.length ? searchAll(terms) : true;
  }
  let data;
  try {
    data = await getCity(city);
  } catch {
    if (version !== loadVersion) return;
    $("status").textContent = t("資料載入失敗，請檢查網路後重試。");
    const retry = document.createElement("button");
    retry.className = "btn map"; retry.textContent = t("重新載入");
    retry.onclick = () => loadCity(city, saved);
    $("stops").replaceChildren(retry);
    return;
  }
  if (version !== loadVersion) return;
  applyDistrict(data, saved.village);
  if (!keepList) renderStops();
  if (saved.stopKey) {
    const s = findSavedStop(data, saved.stopKey);
    if (s) selectStop(s, data);
    else toast(t("已不在最新資料中"));
  }
}

function applyDistrict(data, village) {
  cityData = data;
  $("city").value = data?.city || "";
  const vSel = $("village");
  vSel.disabled = !data;
  const villages = data ? [...new Set(data.stops.map(s => s[1]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "zh-Hant-TW")) : [];
  vSel.replaceChildren(new Option(data ? t("全部里") : t("先選行政區"), ""), ...villages.map(v => new Option(v, v)));
  if (villages.includes(village)) vSel.value = village;
  if (region) {
    vSel.disabled = !villages.length;
    if (!villages.length && data) vSel.replaceChildren(new Option("未提供里別", ""));
  }
  $("q").disabled = false;
  syncControls();
}

function stopItemHTML({ group, data, d }, i) {
  const s = group[0];
  const street = s[0].replace(/^臺北市/, "");
  const address = street !== data.city && street.startsWith(data.city) ? street.slice(data.city.length) : street;
  return `<button type="button" class="stop-item" data-i="${i}" data-addr="${esc(s[0])}" data-city="${esc(data.city)}">
      <span class="stop-name">${esc(address)}<br><span class="v">${esc(data.city + s[1])}・${group.length > 1 ? esc(t("這裡有 {n} 班", { n: group.length })) : esc(s[8])}</span><span class="stop-service"></span></span>
      <span class="tcol"><span class="stop-day"></span><span class="t"></span>${d === undefined ? "" : `<span class="dist">${fmtDist(d)}</span>`}</span>
    </button>`;
}
function markSelected() {
  document.querySelectorAll(".stop-item").forEach(e => {
    const selected = !!selStop && shownRows[+e.dataset.i]?.group.includes(selStop);
    e.classList.toggle("sel", selected);
    e.setAttribute("aria-pressed", selected);
  });
}

let resultRows = [], mapRows = [], shownRows = [], resultHint = "", resultMinute = -1, walkRows = [];
const RESULT_BATCH = 60;
let resultWindow = "all", resultLimit = RESULT_BATCH;
function missingDistricts(results) {
  const missing = cityNames.filter((_, i) => results[i]?.status === "rejected");
  return missing.length ? t("部分班表未載入，結果不含{areas}。", { areas: missing.map(cityLabel).join(t("、")) }) : "";
}
function setResultRows(rows, hint = "", { center = null, located = false, walkable = [], mappable = rows, missing = "" } = {}) {
  mapCenter = center;
  mapLocated = located;
  mapRows = mappable;
  walkRows = walkable;
  syncControls();
  resultRows = rows;
  resultHint = hint;
  $("partialResults").textContent = missing;
  $("partialRetry").hidden = !missing || !!center;
  resetResultList();
  if (!$("stopMap").hidden) updateStopMap();
}
function resetResultList() {
  resultLimit = RESULT_BATCH;
  $("stops").scrollTop = 0;
  refreshResultTimes(true);
}
function inResultWindow(at, now) {
  if (resultWindow === "all") return true;
  if (!at) return false;
  // Includes scheduled dwell across midnight. Today ends at local midnight even for 24:xx runs.
  return resultWindow === "today" ? dayNum(at) <= dayNum(now) : at - now <= 3600000;
}
function setResultWindow(value) {
  resultWindow = value;
  resetResultList();
}
$("timeFilter").onclick = event => {
  const button = event.target.closest("[data-window]");
  if (button && button.getAttribute("aria-pressed") !== "true") setResultWindow(button.dataset.window);
};
function timeFallback(upcoming, now) {
  const first = upcoming && t("下一班表定 {day} {time}", {
    day: dayLabel(upcoming.at, now), time: scheduleRange(upcoming.stop)
  });
  return `<div class="no-time"><b>${esc(t("這段時間沒有已確認的班次"))}</b>
    ${first ? `<button type="button" class="next-match" id="nextMatch">
      ${icon("calendar")}<strong>${esc(first)}</strong><span>${esc(upcoming.stop[0])}</span><span aria-hidden="true">›</span></button>` : ""}
    <button type="button" id="showAllTimes" class="btn">${esc(t("查看全部時間"))}</button></div>`;
}
function refreshResultTimes(rebuild = false) {
  const now = tpeNow(), minute = Math.floor(now.getTime() / 60000);
  if (!rebuild && minute === resultMinute) return;
  resultMinute = minute;
  refreshWalk(now);
  if (!rebuild) window.TrashMap?.refresh();
  const valid = (region || taipei).useful();
  if (!valid) resultWindow = "all";
  const filtered = resultWindow !== "all";
  const list = $("stops"), focused = list.contains(document.activeElement) && document.activeElement;
  const sort = valid && $("sortNext").checked;
  $("timeFilter").hidden = !valid || !resultRows.length;
  $("timeFilter").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.window === resultWindow));
  $("sortLabel").hidden = !valid || resultRows.length < 2;
  const runs = new Map();
  const runFor = row => {
    if (!runs.has(row)) runs.set(row, nextGroupRun(row.group, now, filtered));
    return runs.get(row);
  };
  let upcoming;
  let rows = filtered ? resultRows.filter(row => {
    const run = runFor(row);
    if (inResultWindow(run.at, now)) return true;
    if (run.at && (!upcoming || run.at < upcoming.at)) upcoming = { ...run, data: row.data };
    return false;
  }) : resultRows;
  if (sort && (rebuild || !focused || filtered)) {
    rows = rows.slice().sort((a, b) => (runFor(a).at ?? Infinity) - (runFor(b).at ?? Infinity));
  }
  const count = filtered && resultRows.length ? t("符合 {n} 站", { n: rows.length }) : "";
  if ($("timeCount").textContent !== count) $("timeCount").textContent = count;
  const visible = sort && focused && !filtered && !rebuild ? shownRows : rows.slice(0, resultLimit);
  const more = rows.length - visible.length;
  const empty = filtered && resultRows.length && !rows.length;
  // An empty list can stay empty at midnight while its next run changes from tomorrow to today.
  const fallback = empty ? dayNum(now) + "/" + (upcoming?.at.getTime() ?? "") : "";
  if (rebuild || visible.length !== shownRows.length || visible.some((row, i) => row !== shownRows[i]) ||
      list.dataset.total !== String(rows.length) || list.dataset.fallback !== fallback) {
    const oldIndex = focused ? +focused.dataset.i : -1;
    const oldRow = shownRows[oldIndex];
    shownRows = visible;
    list.dataset.total = rows.length;
    list.dataset.fallback = fallback;
    const extra = more > 0 ? `<button type="button" class="btn more-stops" id="showMoreStops">${esc(t("再顯示 {n} 站（還有 {left} 站）", { n: Math.min(RESULT_BATCH, more), left: more }))}</button>` : "";
    list.innerHTML = empty ? timeFallback(upcoming, now) : shownRows.map(stopItemHTML).join("") + extra + resultHint;
    if (empty && upcoming) {
      $("nextMatch").onclick = () => {
        const now = tpeNow();
        if (+nextOccur(upcoming.stop, null, dwellMs(upcoming.stop), now) !== +upcoming.at) {
          refreshResultTimes(true);
          return toast(t("班次已更新，請重新選擇。"));
        }
        openResult(upcoming.data, upcoming.stop, "next");
      };
    }
    markSelected();
    if (focused && !rebuild) {
      const same = shownRows.indexOf(oldRow);
      const target = same >= 0 ? list.children[same] : (focused.id && $(focused.id)) || list.children[oldIndex] || list.querySelector("button");
      (target || $("resultsTop")).focus({ preventScroll: true });
    }
  }
  list.querySelectorAll(".stop-item").forEach((el, i) => {
    const { stop, at } = runFor(shownRows[i]);
    const active = !!at && at <= now && !!dwellMs(stop);
    const uncertain = hasUnconfirmedSchedule(stop);
    el.querySelector(".tcol").classList.toggle("active", active);
    const soon = at && at > now && at - now <= 3600000;
    el.querySelector(".stop-day").textContent = uncertain ? t("收運項目待確認") : active ? t("表定停靠中") :
      at ? dayLabel(at, now) + (soon ? " · " + shortCountdown(at - now) : "") : t("目前無收運資訊");
    el.querySelector(".t").textContent = at || uncertain ? scheduleRange(stop) : "";
    const items = at ? runItems(stop, at) : [];
    el.querySelector(".stop-service").textContent = items.length && items.length < TYPES.length ? items.join(t("、")) : "";
  });
}
const walkMinutes = meters => Math.max(1, Math.ceil(meters * 1.3 / 70));
// Check each departure, even when another run at the same address is too early.
// The time budget is based on the actual arrival minute, never the departure grace period.
function walkSuggestions(now) {
  if (!walkRows.length || !(region || taipei).useful()) return [];
  const type = Number($("walkType").value);
  const choices = [];
  for (const { data, group } of walkRows) {
    let best = null;
    for (const stop of group) {
      const meters = stopDistance(stop, ...mapCenter);
      if (!(meters <= 800)) continue;
      const walk = walkMinutes(meters);
      const allowance = (walk + 2) * 60000;
      const at = nextOccur(stop, type, 0, new Date(+now + allowance));
      if (!at || at - now > 3600000 || (best && best.at <= at)) continue;
      best = { data, stop, at, walk, meters, leave: new Date(+at - allowance) };
    }
    if (best) choices.push(best);
  }
  return choices.sort((a, b) => a.at - b.at || a.meters - b.meters).slice(0, 3);
}
function refreshWalk(now) {
  const box = $("walkPanel"), results = $("walkResults");
  box.hidden = !walkRows.length || !(region || taipei).useful();
  if (box.hidden) { results.replaceChildren(); return; }
  $("walkOrigin").textContent = mapLocated
    ? t("從定位點出發，找 800 公尺內、未來一小時的班次。")
    : t("從地圖選點出發，找 800 公尺內、未來一小時的班次。");
  const options = walkSuggestions(now);
  const keep = document.activeElement?.closest("#walkResults button");
  const nodes = options.map(({ data, stop, at, leave, meters, walk }) => {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "walk-choice";
    item.dataset.key = data.city + "~" + stopKey(stop);
    const arrival = (dayNum(at) !== dayNum(now) ? dayLabel(at, now) + " " : "") + clockLabel(at);
    const depart = dayNum(leave) !== dayNum(now) ? dayLabel(leave, now) + " " + clockLabel(leave) : clockLabel(leave);
    item.innerHTML = `<span class="walk-time">${esc(arrival)}<small>${esc(t("表定到站"))}</small></span>
      <span><b>${esc(stop[0].replace(/^臺北市/, ""))}</b><small>${esc(t("步行約 {m} 分鐘", { m: walk }))} · ${fmtDist(meters)}</small>
      <strong>${esc(t("建議 {time} 前出發", { time: depart }))}</strong></span>`;
    item.onclick = () => {
      const current = tpeNow();
      if (!walkSuggestions(current).some(run => run.stop === stop && +run.at === +at)) {
        refreshWalk(current);
        return toast(t("班次已更新，請重新選擇。"));
      }
      openResult(data, stop, "walk");
    };
    return item;
  });
  if (!nodes.length) {
    const note = document.createElement("p");
    note.textContent = t("這段時間沒有預留足夠步行時間的班次，可查看下方完整清單。");
    nodes.push(note);
  }
  results.replaceChildren(...nodes);
  if (keep) (nodes.find(item => item.dataset.key === keep.dataset.key) || $("walkType")).focus({ preventScroll: true });
}
$("walkType").onchange = () => refreshWalk(tpeNow());
$("sortNext").onchange = resetResultList;
$("stops").onclick = async e => {
  const button = e.target.closest(".stop-item");
  if (button) {
    const { data, group } = shownRows[+button.dataset.i];
    const now = tpeNow(), run = nextGroupRun(group, now, resultWindow !== "all");
    if (!inResultWindow(run.at, now)) {
      refreshResultTimes(true);
      return toast(t("班次已更新，請重新選擇。"));
    }
    await openResult(data, run.stop);
  } else if (e.target.closest("#showMoreStops")) {
    const start = shownRows.length;
    resultLimit += RESULT_BATCH;
    refreshResultTimes(true);
    const next = $("stops").children[start];
    next?.focus({ preventScroll: true });
    next?.scrollIntoView({ block: "nearest" });
  } else if (e.target.closest("#showAllTimes")) {
    setResultWindow("all");
    $("timeFilter").querySelector("button").focus({ preventScroll: true });
  } else if (e.target.closest("#searchRoadBtn")) {
    $("q").value = e.target.closest("#searchRoadBtn").dataset.query;
    if (await editSearch() && document.activeElement !== $("q")) {
      reveal($("resultsTop"), $("stops").querySelector(".stop-item") || $("resultsTop"));
    }
  } else if (e.target.closest("#searchAllBtn")) {
    const q = $("q").value;
    $("city").value = "";
    if (await loadCity("", { query: q }) && document.activeElement !== $("q")) reveal($("resultsTop"), $("resultsTop"));
  }
};
function editSearch() {
  geoVersion++;
  resetSelection();
  syncControls();
  resetGeoBtn();
  $("geoMessage").hidden = true;
  return renderStops();
}
function syncControls() {
  $("clearQuery").hidden = !$("q").value;
  $("resetLookup").hidden = !$("q").value && !$("city").value && !mapCenter;
}
$("clearQuery").onclick = () => {
  $("q").value = "";
  editSearch();
  $("q").focus({ preventScroll: true });
};
$("resetLookup").onclick = () => {
  geoVersion++;
  searchVersion++;
  resetSelection();
  storage.removeItem("tpe-trash");
  $("sortNext").checked = false;
  resultWindow = "all";
  $("q").value = $("city").value = "";
  loadCity("");
  reveal($("lookup"), $("q"));
};
$("q").onkeydown = async event => {
  if (event.isComposing || event.key !== "Enter") return;
  event.preventDefault();
  const current = $("q").value;
  if (!await renderStops() || current !== $("q").value || document.activeElement !== $("q")) return;
  const row = $("stops").querySelector(".stop-item");
  if (row && shownRows.length === 1) row.click();
  else reveal($("resultsTop"), row || $("resultsTop"));
};
$("village").onchange = editSearch;
$("q").oninput = editSearch;
const searchTerms = () => TrashAddress.terms($("q").value);

// Offer a shorter query only when it really has matches in the current area.
// A pickup point along a street is not necessarily the user's nearest stop.
function emptySearch(stops, allowAll) {
  const query = $("q").value.normalize("NFKC").trim();
  const street = query.match(/^(.+(?:路|街|大道)(?:\s*[0-9〇零一二兩三四五六七八九十百千]+段)?)\s*[0-9〇零一二兩三四五六七八九十百千之巷弄號樓~－\s-]+$/u)?.[1];
  const terms = street && TrashAddress.terms(street);
  const suggestion = terms && stops.some(stop => terms.every(term => stop.k.includes(term)));
  const message = suggestion ? esc(t("這個門牌沒有列為清運點，可改查同一路段。"))
    : t("找不到清運點 😢<br>試試只輸入路名，例如「復興南路」或「市場」");
  return `<div class="hint">${message}
    ${suggestion ? `<button type="button" class="btn" id="searchRoadBtn" data-query="${esc(street)}">${esc(t("改查「{street}」", { street }))}</button>` : ""}
    ${allowAll ? `<button type="button" class="btn map" id="searchAllBtn">${esc(t("改搜全台北市"))}</button>` : ""}</div>`;
}

// 沒選行政區時直接搜尋全台北市
let searchVersion = 0;
$("partialRetry").onclick = async () => {
  $("partialRetry").disabled = true;
  try {
    resetSelection();
    applyDistrict(null, "");
    if (await searchAll(searchTerms()) && document.activeElement !== $("q")) reveal($("resultsTop"), $("resultsTop"));
  } finally { $("partialRetry").disabled = false; }
};
async function searchAll(terms) {
  const version = ++searchVersion;
  if (!terms.length) { setResultRows([]); $("status").textContent = DEFAULT_STATUS; return true; }
  // Don't let a tap on stale results select a district and cancel an in-flight query.
  if ((resultRows.length || resultHint) && cityNames.some(city => !loadedCities.has(city))) setResultRows([]);
  $("status").textContent = t("正在搜尋全台北市…");
  const results = await Promise.allSettled(cityNames.map(getCity));
  if (version !== searchVersion || cityData || $("city").value) return false;
  const cities = results.filter(r => r.status === "fulfilled").map(r => r.value);
  if (!cities.length) { setResultRows([]); $("status").textContent = t("資料載入失敗，請檢查網路後重試。"); return true; }
  const hits = cities.flatMap(c => groupStops(c.stops.filter(s => terms.every(t => s.k.includes(t))), c).map(group => ({ data: c, group })));
  const missing = missingDistricts(results);
  $("status").textContent = missing ? t("找到 {n} 個清運點", { n: hits.length }) : t("全台北市找到 {n} 個地點", { n: hits.length });
  setResultRows(hits, hits.length ? "" : emptySearch(cities.flatMap(c => c.stops), false), { missing });
  return true;
}

function renderStops() {
  const terms = searchTerms();
  if (!cityData) { if (!$("city").value) return searchAll(terms); return; }
  searchVersion++;
  const v = $("village").value;
  let list = cityData.stops;
  if (v) list = list.filter(s => s[1] === v);
  const area = list;
  if (terms.length) list = list.filter(s => terms.every(t => s.k.includes(t)));
  const groups = groupStops(list, cityData);
  $("status").textContent = groups.length === list.length ? t("找到 {n} 個清運點", { n: list.length }) : t("找到 {g} 個地點（共 {n} 個時段）", { g: groups.length, n: list.length });
  setResultRows(groups.map(group => ({ data: cityData, group })), groups.length ? "" : emptySearch(area, terms.length));
  return true;
}

// ===== 時間計算（固定台北時間）=====
const hasUnconfirmedSchedule = stop => !(region || taipei).useful() || stop?.[10] === true;
// 找下一次收運：grace > 0 時，剛過表定的這班仍算「下一班」
function nextOccur(s, flagIdx, grace = 0, now = tpeNow()) {
  if (hasUnconfirmedSchedule(s)) return null;
  // null 代表任一項目，含僅資源回收的班次。
  const [hh, mm] = s[2].split(":").map(Number);
  // Two Wednesdays can be affected. Test the service date before rolling 24:xx into the next day.
  for (let d = -1; d <= 21; d++) {
    const cand = new Date(now);
    cand.setUTCDate(now.getUTCDate() + d);
    const weekday = cand.getUTCDay();
    if (flagIdx === null ? !TYPES.some(type => s[type.idx][weekday] === "1") : s[flagIdx][weekday] !== "1") continue;
    if (serviceException(cand)) continue;
    cand.setUTCHours(hh, mm, 0, 0);
    if (cand.getTime() > now.getTime() - grace) return cand;
  }
  return null;
}
const minuteOfService = hm => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3));
function dwellMs(s) {
  if (!s[9]) return 0;
  return Math.max(0, minuteOfService(s[9]) - minuteOfService(s[2])) * 60000;
}
// 同分鐘到離的沿線班次不延長停靠時間。
const pickupWindow = s => s[9] ? dwellMs(s) : region ? 0 : GRACE_MS;
const eventDuration = s => s[9] ? Math.max(60000, dwellMs(s)) : 10 * 60000;
function describeNext(s, now = tpeNow()) {
  const duration = dwellMs(s);
  const t = nextOccur(s, null, pickupWindow(s), now);
  if (!t) return null;
  const diff = t - now;
  const active = diff <= 0 && duration > 0;
  return { t, diff, active, remaining: diff + duration, passed: diff <= 0, passedMin: Math.max(1, Math.ceil(-diff / 60000)), soon: diff <= SOON_MS };
}
const dayNum = t => Math.floor(t.getTime() / 86400000);
function dayLabel(date, now = tpeNow()) {
  const d = dayNum(date) - dayNum(now);
  const wd = WD[date.getUTCDay()];
  return d === 0 ? t("今天") : d === 1 ? t("明天") : d === 2 ? t("後天（週{wd}）", { wd }) : t("{m}/{d}（週{wd}）", { m: date.getUTCMonth() + 1, d: date.getUTCDate(), wd });
}
const clockLabel = date => date.toISOString().slice(11, 16);
// 來源把跨午夜的班次記在前一個服務日，例如週二 24:11 是週三 00:11。
const crossesMidnight = stop => Number(stop[2].slice(0, 2)) >= 24;
function runItems(stop, at) {
  const day = (at.getUTCDay() + 7 - Number(crossesMidnight(stop))) % 7;
  return TYPES.filter(type => stop[type.idx][day] === "1").map(type => type.id === "g" ? t("一般垃圾") : type.label);
}
const localClock = time => String(Number(time.slice(0, 2)) % 24).padStart(2, "0") + time.slice(2);
const scheduleClock = stop => localClock(stop[2]);
const scheduleRange = s => scheduleClock(s) + (dwellMs(s) ? "–" + localClock(s[9]) : "");
function longCountdown(diff) {
  const h = Math.floor(diff / 3600000), m = Math.floor(diff % 3600000 / 60000), sec = Math.floor(diff % 60000 / 1000);
  if (diff < 3600000) return t("{m} 分 {s} 秒", { m, s: sec });
  if (diff < 86400000) return t("{h} 小時 {m} 分", { h, m });
  return t("{d} 天 {h} 小時", { d: Math.floor(diff / 86400000), h: h % 24 });
}
function shortCountdown(diff) {
  const h = Math.floor(diff / 3600000), m = Math.floor(diff % 3600000 / 60000);
  if (diff < 3600000) return t("還有 {m} 分", { m: Math.max(1, Math.ceil(diff / 60000)) });
  if (diff < 86400000) return t("還有 {h} 小時 {m} 分", { h, m });
  return t("{d} 天後", { d: Math.ceil(diff / 86400000) });
}
const RECYCLE_KIND = w => (w === 1 || w === 5) ? t("平面類（紙類、衣物）") : (w === 2 || w === 4 || w === 6) ? t("立體類（瓶罐、容器）") : "";
function todayBoxHTML(s, n) {
  if (!n) return esc(t("此清運點目前無收運資訊"));
  const w = (n.t.getUTCDay() - Number(crossesMidnight(s)) + 7) % 7;
  const chips = TYPES.filter(type => s[type.idx][w] === "1").map(type =>
    `<span class="chip ${type.cls}">${icon(type.icon)}${type.id === "r" && !region ? t("回收・{kind}", { kind: RECYCLE_KIND(w) }) : type.id === "g" ? t("一般垃圾") : type.label}</span>`).join("");
  const vars = { day: dayLabel(n.t), time: scheduleRange(s) };
  const when = n.passed && !n.active ? t("{day} {time} 這班可能還在路上，可以丟", vars) : t("{day} {time} 可以丟", vars);
  return `<b>${when}</b><div class="chips">${chips}</div>`;
}

// ===== 一點溫柔的話 =====
// 依台北時間顯示常用站問候及例行收運日。
function greeting() {
  const holiday = spring?.headline("", tpeNow());
  if (holiday) return holiday;
  const h = tpeNow().getUTCHours(), w = tpeNow().getUTCDay();
  if (w === 3 || w === 0) return h >= 5 && h < 12 ? t("早安！今天垃圾車休息，你也慢慢來就好 ☕") : t("今天垃圾車休息，你也給自己放個小假吧 ☕");
  if (h >= 5 && h < 11) return t("早安！今天也慢慢來就好，倒垃圾的時間我幫你記著 🌤");
  if (h >= 11 && h < 17) return t("午安，忙了半天，記得喝口水、伸個懶腰 🍵");
  if (h >= 17 && h < 23) return t("晚上好，辛苦一天了。倒完垃圾，就好好休息吧 🌙");
  return t("夜深了，早點休息。明天的事，明天再說就好 ✨");
}
let renderedDay = "";
function updateGreeting() {
  const now = tpeNow(), day = now.getUTCDay(), key = dayNum(now) + ":" + now.getUTCHours();
  if (key === renderedDay) return;
  renderedDay = key;
  spring?.refresh();
  if (region) {
    if (!region.useful()) return;
    $("favGreeting").textContent = region.title;
    const hasService = [...region.districts.values()].some(stops =>
      stops.some(s => TYPES.some(type => s[type.idx][(day + 7 - Number(crossesMidnight(s))) % 7] === "1")));
    $("dayLead").textContent = now.getUTCMonth() + 1 + "/" + now.getUTCDate() + "（週" + WD[day] + "）· " +
      (region.serviceException(now) || (hasService ? "今日有排班" : "今日未查到班次"));
    return;
  }
  $("favGreeting").textContent = greeting();
  const date = t("{m}/{d}（週{wd}）", { m: now.getUTCMonth()+1, d: now.getUTCDate(), wd: WD[day] });
  const kind = RECYCLE_KIND(day);
  const holiday = spring?.headline("", now);
  const state = holiday || (kind ? t("今日例行收運") : t("今日例行停收"));
  $("dayLead").textContent = date + " · " + state;
  $("dayLead").classList.toggle("rest", holiday ? spring.special("", now) === "closed" : !kind);
  $("dayGuide").parentElement.hidden = !!holiday;
  $("dayGuideText").textContent = kind ? t("今天回收{kind}", { kind }) : t("停收日哪裡可以倒垃圾？");
  $("dayGuide").href = kind ? "今天有垃圾車嗎/" : "今天有垃圾車嗎/#dropoff";
  if (!$("weekStrip")) return;
  let holidayWeek = false;
  $("weekStrip").replaceChildren(...[1,2,3,4,5,6,0].map(i => {
    const cell = document.createElement("div");
    const onDate = new Date(+now + ((i + 6) % 7 - (day + 6) % 7) * 86400000);
    const mode = spring?.special("", onDate);
    if (mode) holidayWeek = true;
    const rest = mode ? mode === "closed" : !RECYCLE_KIND(i);
    if (rest) cell.className = "off";
    if (i === day) cell.setAttribute("aria-current", "date");
    const dow = document.createElement("span");
    dow.textContent = WD[i];
    cell.append(dow, i === day ? t("今天") : rest ? t("休") : "✓");
    return cell;
  }));
  document.querySelector(".regular-days").hidden = holidayWeek;
  $("daySummary").textContent = date + " · " + state;
  $("dayItems").textContent = holiday ? spring.affected("", now) : kind ? t("一般垃圾、廚餘與{kind}回收物", { kind }) :
    t("明天恢復例行收運，可準備一般垃圾、廚餘與{kind}回收物。", { kind: RECYCLE_KIND(day+1) });
}
updateGreeting();

// ===== 提醒設定（提前幾分鐘、哪些項目）=====
function getCalPrefs() {
  const p = readJSON("tpe-trash-cal", {});
  const lead = [5, 10, 15, 30].includes(p?.lead) ? p.lead : 10;
  const types = Array.isArray(p?.types) ? p.types.filter(t => TYPES.some(x => x.id === t)) : TYPES.map(x => x.id);
  return { lead, types };
}
function calSummary(p) {
  const names = TYPES.filter(t => p.types.includes(t.id)).map(t => t.label);
  return t("提前 {m} 分鐘・{names}", { m: p.lead, names: names.length ? names.join(t("、")) : t("未選項目") });
}

function selectStop(s, data, push = false) {
  selectedData = data;
  selStop = s;
  window.TrashMap?.select(s);
  storage.setItem("tpe-trash", JSON.stringify({ city: data.city, village: s[1], stopKey: stopKey(s) }));
  const url = new URL(location.href);
  url.hash = encodeURIComponent([data.city, s[1], stopKey(s)].join("~"));
  if (push || history.state?.view === "detail") url.searchParams.delete("map");
  if (push) history.pushState({ view: "detail" }, "", url);
  else history.replaceState(history.state, "", url);
  markSelected();
  renderDetail();
}

function returnLabel() {
  if (originView?.from === "map" && !$("stopMap").hidden) return t("回到地圖");
  if (originView?.from === "fav" && favs.length) return t("回到常用");
  return resultRows.length ? t("回到清單") : t("回到搜尋");
}

// Updates to a saved stop or reminder must not move the control under the user's finger.
function keepPosition(element, change) {
  const top = element.getBoundingClientRect().top;
  change();
  if (element.isConnected) scrollBy({ top: element.getBoundingClientRect().top - top, behavior: "instant" });
}
function syncActions() {
  if (!selStop) return;
  const saved = isFav(selStop), alarm = hasAlarm(selStop);
  const favBtn = $("saveStop"), alarmBtn = $("alarmBtn");
  favBtn.innerHTML = saved ? icon("star-fill") + esc(t("移除常用")) : icon("star") + esc(t("加入常用"));
  favBtn.setAttribute("aria-pressed", String(saved));
  if (alarmBtn) {
    alarmBtn.innerHTML = alarm ? icon("bell-off") + esc(t("取消本頁提醒")) : icon("bell") + esc(t("開著本頁時提醒"));
    alarmBtn.classList.toggle("alarm-on", alarm);
    alarmBtn.setAttribute("aria-pressed", String(alarm));
  }
  $("returnLabel").textContent = returnLabel();
}

$("detail").onkeydown = event => {
  if (event.key === "Escape" && selStop && event.target.tagName !== "SELECT") backToResults();
};
function renderDetail() {
  const s = selStop;
  if (!s || !selectedData) return;
  const uncertain = hasUnconfirmedSchedule(s);
  const nationalRoute = region?.source.includes("ddsPageID=ROUTE") && /^\d+$/.test(s[11]);
  const official = nationalRoute ? region.source.replace("ddsPageID=ROUTE", "ddsPageID=LINEINFO") + "&dbid=" + s[11]
    : region?.source || "https://www.dep-trash-can.gov.taipei/tcr/";
  const siblings = selectedData.groupOf.get(s) || [s];
  const canCheck = !uncertain && $("liveBtn")?.getAttribute("aria-haspopup") === "dialog";
  const plate = canCheck && region?.plateFor(s);
  const checkLine = canCheck && region?.slug === "new-taipei" && /^\d{6}$/.test(s[11]);
  const route = plate && plate === s[8] ? "" : esc(s[8]) + (checkLine ? "" : "・");
  const vehicle = checkLine
    ? `<button type="button" class="line-link" data-live-line="${esc(s[11])}" data-live-area="${esc(selectedData.city)}"
        data-live-stop="${esc(s[0])}" data-live-at="${esc(scheduleRange(s))}" data-live-lat="${esc(s[4])}" data-live-lon="${esc(s[3])}"
        aria-haspopup="dialog">${icon("truck")}查這條路線的車</button>`
    : plate ? `<button type="button" class="plate-link" data-live-plate="${esc(plate)}" aria-haspopup="dialog">${esc(plate)} 查位置</button>` : "";
  const prefs = getCalPrefs();
  if (region) prefs.types = prefs.types.filter(id => TYPES.some(type => type.id === id && s[type.idx].includes("1")));
  const inAppNote = IN_APP === "line"
    ? icon("alert") + t("LINE 內建瀏覽器可能無法下載日曆檔。<a href=\"{url}\">改用手機瀏覽器開啟</a>，或使用 Google 日曆按鈕。", { url: esc(externalUrl()) })
    : IN_APP === "app" ? icon("alert") + esc(t("App 內建瀏覽器可能無法下載日曆檔。請點右上角「⋯」選「在瀏覽器中開啟」，或使用 Google 日曆按鈕。")) : "";
  $("detail").innerHTML = `
    <div class="result">
      <div class="detail-nav">
        <button type="button" class="return-link" id="backToResults"><span aria-hidden="true">←</span> <span id="returnLabel"></span></button>
        <button type="button" id="saveStop" class="btn fav" onclick="toggleFav()"></button>
      </div>
      <div class="sname">${icon("pin")}${esc(s[0])}</div>
      <div class="route"><span class="route-info">${esc(cityLabel(selectedData.city))}${esc(s[1])}・${route}<span>${esc(t("表定 {time}", { time: scheduleRange(s) }))}</span></span> ${vehicle}</div>
      ${siblings.length > 1 ? `<div class="slots" role="group" aria-label="${esc(t("此地點的收運時段"))}"><span>${esc(t("這裡共有 {n} 班：", { n: siblings.length }))}</span>${siblings.map((x, i) =>
        `<button type="button" class="slot${x === s ? " sel" : ""}" data-slot="${i}" aria-pressed="${x === s}">${esc(scheduleRange(x))}<small>${esc(x[8])}</small></button>`).join("")}</div>` : ""}
      ${uncertain ? `<p class="today-box"><b>${esc(t("收運項目待確認"))}</b><br>${region ? "此站沒有可確認的每週班表，暫停倒數和提醒。請先查看官方資料。" : !taipei.useful() ? esc(t("無法確認最新班表，暫停倒數與提醒。可查閱上次的時刻表，連線後請重新載入。")) : esc(t("官方備註有列星期及表定時間，請向清潔隊確認收運項目。本站暫停這一班的倒數、日曆與提醒。"))}</p>` : `
      <a class="detail-holiday" href="spring-2027/#${citySlug || "taipei"}" hidden></a>
      <div class="countdown">
        <div class="next-label">${esc(t("距下次表定收運"))}</div>
        <div class="big"></div>
        <div class="big-note"></div>
      </div>
      <div class="today-box"></div>
      <div class="sub"></div>`}
      <div class="quick-actions">
        <button type="button" class="btn map" onclick="openMap()">${icon("nav")}${region && !s[3] ? "搜尋地址" : esc(t("導航"))}</button>
        <button type="button" class="btn map" onclick="shareLink()">${icon("share")}${esc(t("分享"))}</button>
        ${uncertain ? `<a class="btn map" id="officialSchedule" href="${esc(official)}" target="_blank" rel="noopener noreferrer">${esc(t("查看官方清運路線"))}</a>` : `<button type="button" class="btn map" id="alarmBtn" onclick="toggleAlarm()"></button>`}
      </div>
      ${uncertain ? "" : `
      <details class="cal-opts">
        <summary>${icon("sliders")}${esc(t("提醒設定："))}<span id="calSummary">${esc(calSummary(prefs))}</span></summary>
        <div class="opt-row">
          <label>${esc(t("提前"))} <select id="calLead">${[5, 10, 15, 30].map(m => `<option value="${m}"${m === prefs.lead ? " selected" : ""}>${m}</option>`).join("")}</select> ${esc(t("分鐘提醒"))}</label>
        </div>
        <div class="opt-row" role="group" aria-label="${esc(t("要提醒的項目"))}">
          ${TYPES.filter(t => !region || s[t.idx].includes("1")).map(t => `<label><input type="checkbox" data-type="${t.id}"${prefs.types.includes(t.id) ? " checked" : ""}> ${icon(t.icon, "ty-" + t.cls)}${t.label}</label>`).join("")}
        </div>
        <p>${esc(t("本頁提醒與下載的日曆檔會依照所選項目和提前時間提醒。Google 日曆使用帳號的預設通知時間。"))}</p>
      </details>
      <div class="btns">
        <button type="button" class="btn cal" onclick="downloadICS()">${icon("calendar")}${esc(t("加入日曆（每週提醒）"))}</button>
        <span class="gcal-wrap" id="gcal"></span>
      </div>
      <p class="calendar-holiday" hidden></p>
      <div class="wtable">
        <div class="wt-cell wt-label"></div>
        ${WD.map(w => `<div class="wt-cell wt-head">${w}</div>`).join("")}
        ${TYPES.map(type =>
          `<div class="wt-cell wt-label">${icon(type.icon, "ty-" + type.cls)}${type.id === "r" ? t("回收") : type.label}</div>` +
          WD.map((w, i) => `<div class="wt-cell ${s[type.idx][i] === "1" ? "wt-on " + type.cls : "wt-off"}">${s[type.idx][i] === "1" ? "✓" : s[type.idx][i] === "?" ? "?" : "·"}</div>`).join("")
        ).join("")}
      </div>
      <div class="legend">${region ? "僅依已知收運日計算。✓ 表示收運，· 表示未排班，? 表示資料未提供。實際時間請以現場和清潔隊公告為準。" : esc(t("時間依市府表定到站與離站時間計算，實際以現場為準。回收原則上週一、五收平面類，週二、四、六收立體類。"))}</div>
      ${crossesMidnight(s) ? `<div class="legend">${esc(t("這班在隔天凌晨 {time} 抵達，週表與回收分類依前一晚的收運日。", { time: scheduleClock(s) }))}</div>` : ""}
      ${inAppNote ? `<p class="inapp">${inAppNote}</p>` : ""}`}
    </div>`;
  syncActions();
  $("backToResults").onclick = backToResults;
  $("detail").querySelectorAll("[data-slot]").forEach(el => {
    el.onclick = () => {
      if (el.getAttribute("aria-pressed") === "true") return;
      const expanded = $("detail").querySelector(".cal-opts")?.open ?? false;
      keepPosition($("detail"), () => {
        selectStop(siblings[+el.dataset.slot], selectedData);
        const options = $("detail").querySelector(".cal-opts");
        if (options) options.open = expanded;
        $("detail").querySelector(".slot.sel").focus({ preventScroll: true });
      });
    };
  });
  if (uncertain) {
    document.title = BASE_TITLE;
    return;
  }
  const onPrefs = () => {
    const p = { lead: +$("calLead").value, types: [...$("detail").querySelectorAll("[data-type]")].filter(c => c.checked).map(c => c.dataset.type) };
    storage.setItem("tpe-trash-cal", JSON.stringify(p));
    $("calSummary").textContent = calSummary(p);
    if (hasAlarm(s) && !hasReminderItems(s, p)) {
      storage.removeItem("tpe-trash-alarm");
      syncActions();
      toast(t("已取消本頁提醒"));
    }
    renderGcal();
  };
  $("calLead").onchange = onPrefs;
  $("detail").querySelectorAll("[data-type]").forEach(c => { c.onchange = onPrefs; });
  renderGcal();
  updateDetail();
}
function updateDetail() {
  const s = selStop, box = $("detail").querySelector(".result");
  if (!s || !box || hasUnconfirmedSchedule(s)) return;
  const now = tpeNow();
  const n = describeNext(s, now);
  const holiday = box.querySelector(".detail-holiday");
  const reminderNote = box.querySelector(".calendar-holiday");
  const dayKey = dayNum(now) + ":" + (n ? dayNum(n.t) : "");
  if (holiday && holiday.dataset.day !== dayKey) {
    holiday.dataset.day = dayKey;
    const message = spring?.affected(citySlug, now) || spring?.upcoming(citySlug, now, n?.t);
    holiday.hidden = !message;
    holiday.textContent = message ? message + " " + spring.guide : "";
    reminderNote.hidden = !spring?.active(now) || !exceptionDays.some(day => day >= dayNum(now) * 86400000);
    reminderNote.textContent = reminderNote.hidden ? "" : spring.calendar;
  }
  const other = earlierToday(selectedData, s, n, now);
  const siblings = selectedData.groupOf.get(s);
  box.querySelectorAll(".slot").forEach((slot, i) => {
    const label = other?.stop === siblings[i] ? (other.at <= now ? t("表定停靠中") : t("今天還有")) : "";
    if (label && !slot.querySelector(".slot-sooner")) slot.appendChild(document.createElement("span")).className = "slot-sooner";
    const badge = slot.querySelector(".slot-sooner");
    if (badge && !label) badge.remove();
    else if (badge && badge.textContent !== label) badge.textContent = label;
  });
  const fmtD = date => !date ? "－" : `${date.getUTCMonth()+1}/${date.getUTCDate()}(${WD[date.getUTCDay()]}) ${clockLabel(date)}`;
  const set = (sel, text) => { const el = box.querySelector(sel); if (el.textContent !== text) el.textContent = text; };
  const weekday = n && (n.t.getUTCDay() - Number(crossesMidnight(s)) + 7) % 7;
  const otherService = region && n && s[5][weekday] !== "1";
  const service = otherService ? TYPES.filter(type => s[type.idx][weekday] === "1").map(type => type.label).join("、") : "";
  set(".next-label", n?.active ? t("距表定離站") : otherService ? "距下次" + service + "收運" : t("距下次表定收運"));
  set(".big", !n ? t("此清運點目前無收運資訊") : n.active ? longCountdown(n.remaining) : n.passed ? t("表定已過 {m} 分鐘", { m: n.passedMin }) : longCountdown(n.diff));
  set(".big-note", !n ? "" : n.active ? t("表定停靠中") : n.passed ? t("車可能還在路上，留意垃圾車音樂。") : n.soon ? t("快到了！現在可以準備出門。") : "");
  box.querySelector(".countdown").classList.toggle("soon", !!n && n.soon);
  const title = !n ? BASE_TITLE : `${n.active ? t("表定停靠中") : n.passed ? t("可能還在路上") : shortCountdown(n.diff)}・${clockLabel(n.t)}｜${t("台北倒垃圾")}`;
  if (document.title !== title) document.title = title;
  const [nG, nR, nF] = TYPES.map(t => nextOccur(s, t.idx, pickupWindow(s)));
  const same = nG && +nG === +nR && +nG === +nF;
  set(".sub", same ? "" : t("垃圾 {g}｜回收 {r}｜廚餘 {f}", { g: fmtD(nG), r: fmtD(nR), f: fmtD(nF) }));
  const today = todayBoxHTML(s, n), tb = box.querySelector(".today-box");
  if (tb.dataset.html !== today) { tb.innerHTML = today; tb.dataset.html = today; }
  const wd = serviceException(now) ? -1 :
    n?.active && crossesMidnight(s) ? (n.t.getUTCDay() + 6) % 7 : now.getUTCDay();
  box.querySelectorAll(".wt-head").forEach((head, i) => head.classList.toggle("today", i === wd));
}

// 每秒更新倒數（詳細資訊＋收藏卡片），只改文字不重建，避免鍵盤焦點跳走
setInterval(() => { updateDetail(); updateFavTimes(); checkAlarm(); updateGreeting(); refreshResultTimes(); }, 1000);

// ===== 小通知 =====
let toastTimer = null;
function toast(message, ms = 4000) {
  const box = $("toast");
  box.querySelector("span").textContent = message;
  box.hidden = false;
  clearTimeout(toastTimer);
  if (ms) toastTimer = setTimeout(() => { box.hidden = true; }, ms);
}
$("toast").querySelector("button").onclick = () => { $("toast").hidden = true; };

// ===== 離線提示 =====
const syncOnline = () => { $("offline").hidden = navigator.onLine !== false; };
addEventListener("online", syncOnline);
addEventListener("offline", syncOnline);
syncOnline();

// ===== 開著本頁時提醒（通知＋震動＋提示音）=====
// 網頁無法在關閉後推播；這是給「在家等車、頁面開著」的人用，長期提醒仍以日曆為主
let audioCtx = null;
const getAlarm = () => {
  const a = readJSON("tpe-trash-alarm", null);
  return a && typeof a.city === "string" && typeof a.stopKey === "string" ? a : null;
};
const hasAlarm = s => { const a = getAlarm(); return !!a && !!selectedData && a.city === selectedData.city && findSavedStop(selectedData, a.stopKey) === s; };
const hasReminderItems = (s, prefs) => TYPES.some(type => prefs.types.includes(type.id) && s[type.idx].includes("1"));
async function toggleAlarm() {
  const s = selStop, data = selectedData;
  if (!s || hasUnconfirmedSchedule(s)) return;
  if (hasAlarm(s)) {
    storage.removeItem("tpe-trash-alarm");
    toast(t("已取消本頁提醒"));
  } else {
    if (!hasReminderItems(s, getCalPrefs())) {
      const panel = $("detail").querySelector(".cal-opts");
      panel.open = true;
      panel.querySelector("input")?.focus();
      return toast(t("請先在「提醒設定」勾選至少一個項目。"));
    }
    try { audioCtx ||= new (window.AudioContext || window.webkitAudioContext)(); } catch {}
    if ("Notification" in window && Notification.permission === "default") {
      try { await Notification.requestPermission(); } catch {}
    }
    if (s !== selStop || data !== selectedData || hasUnconfirmedSchedule(s) || !hasReminderItems(s, getCalPrefs())) return;
    storage.setItem("tpe-trash-alarm", JSON.stringify({ city: data.city, stopKey: stopKey(s) }));
    toast(t("好的！垃圾車表定到達前 {m} 分鐘會提醒你。請保持本頁開啟；手機鎖定時可能延遲，建議同時加入日曆。", { m: getCalPrefs().lead }), 8000);
  }
  syncActions();
}
function checkAlarm() {
  const a = getAlarm();
  if (!a || !(region || taipei).useful()) return;
  const data = loadedCities.get(a.city);
  if (!data) {
    if (cityNames.includes(a.city) && !cityCache.has(a.city) &&
        (!failedCities.has(a.city) || Date.now() - failedCities.get(a.city) >= 60000)) getCity(a.city).catch(() => {});
    return;
  }
  const s = findSavedStop(data, a.stopKey);
  const n = s && describeNext(s);
  if (!n || a.firedFor === n.t.getTime() || n.passed) return;
  const prefs = getCalPrefs();
  const weekday = (n.t.getUTCDay() + 7 - Number(crossesMidnight(s))) % 7;
  if (n.diff > prefs.lead * 60000 || !TYPES.some(type =>
    prefs.types.includes(type.id) && s[type.idx][weekday] === "1")) return;
  storage.setItem("tpe-trash-alarm", JSON.stringify({ ...a, firedFor: n.t.getTime() }));
  fireAlarm(s, n);
}
function fireAlarm(s, n) {
  const message = t("🚛 垃圾車約 {m} 分鐘後到 {addr}（表定 {time}），慢慢來，辛苦了！", { m: Math.max(1, Math.ceil(n.diff / 60000)), addr: s[0].replace(/^臺北市/, ""), time: scheduleClock(s) });
  toast(message, 0);
  try { navigator.vibrate?.([300, 150, 300, 150, 300]); } catch {}
  try {
    if (audioCtx) {
      audioCtx.resume?.();
      [0, 0.35, 0.7].forEach(offset => {
        const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
        osc.frequency.value = 880; gain.gain.value = 0.15;
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(audioCtx.currentTime + offset); osc.stop(audioCtx.currentTime + offset + 0.2);
      });
    }
  } catch {}
  if ("Notification" in window && Notification.permission === "granted") {
    const options = { body: message, icon: "assets/icon-192.png", tag: storageKey("tpe-trash-alarm") };
    const fallback = () => { try { new Notification(t("台北倒垃圾"), options); } catch {} };
    if (navigator.serviceWorker) navigator.serviceWorker.getRegistration().then(reg => reg ? reg.showNotification(t("台北倒垃圾"), options) : fallback(), fallback);
    else fallback();
  }
}

function openMap() {
  if (!selStop[3] || !selStop[4]) {
    const query = [...new Set([region?.name, selectedData.city, selStop[0]].filter(Boolean))].join(" ");
    window.open("https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(query), "_blank", "noopener,noreferrer");
    return;
  }
  window.open(`https://www.google.com/maps/dir/?api=1&destination=${selStop[4]},${selStop[3]}&travelmode=walking`, "_blank", "noopener,noreferrer");
}

async function shareLink() {
  // Back can leave the selected detail visible while the URL points at the list or map.
  const link = new URL(location.href);
  link.search = "";
  link.hash = encodeURIComponent([selectedData.city, selStop[1], stopKey(selStop)].join("~"));
  const url = link.href;
  const text = t("🚛 {addr} 的垃圾車時間表（台北市垃圾車倒數・sectools.tw）", { addr: selStop[0] });
  if (navigator.share) {
    try {
      await navigator.share({ title: text, text, url });
      return;
    } catch (error) {
      if (error?.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast(t("連結已複製！可以貼給家人了"));
  } catch { prompt(t("請複製以下連結"), url); }
}

// ===== 產生 .ics（每週重複 + 提醒）=====
function icsDate(t) {
  const p = n => String(n).padStart(2, "0");
  return `${t.getUTCFullYear()}${p(t.getUTCMonth()+1)}${p(t.getUTCDate())}T${p(t.getUTCHours())}${p(t.getUTCMinutes())}00`;
}
function icsText(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}
function foldICS(line) {
  let result = "", width = 0;
  for (const char of line) {
    const bytes = new TextEncoder().encode(char).length;
    if (width + bytes > 75) { result += "\r\n "; width = 1; }
    result += char; width += bytes;
  }
  return result;
}
const byDay = (stop, flags) => [...flags]
  .map((flag, i) => flag === "1" ? ICS_DAY[(i + Number(crossesMidnight(stop))) % 7] : null)
  .filter(Boolean).join(",");
function makeEvent(s, type, lead) {
  const start = nextOccur(s, type.idx);
  if (!start) return "";
  const end = new Date(start.getTime() + eventDuration(s));
  const days = byDay(s, s[type.idx]);
  const excluded = exceptionDays
    .map(day => new Date(day + Number(crossesMidnight(s)) * 86400000 + start.getTime() % 86400000))
    .filter(date => date > start && days.split(",").includes(ICS_DAY[date.getUTCDay()]))
    .map(icsDate);
  return [
    "BEGIN:VEVENT",
    `UID:${encodeURIComponent((region?.slug || "") + selectedData.city + "|" + stopKey(s))}-${type.idx}@tpe-trash`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`,
    `DTSTART;TZID=Asia/Taipei:${icsDate(start)}`,
    `DTEND;TZID=Asia/Taipei:${icsDate(end)}`,
    `RRULE:FREQ=WEEKLY;BYDAY=${days}`,
    ...excluded.map(date => `EXDATE;TZID=Asia/Taipei:${date}`),
    `SUMMARY:${icsText(t("{emoji} {label}車來了－{addr}", { emoji: type.emoji, label: type.label, addr: s[0] }))}`,
    `LOCATION:${selectedData.city}${icsText(s[1])} ${icsText(s[0])}`,
    `DESCRIPTION:${icsText(t("表定時間 {time}（{route}）", { time: scheduleRange(s), route: s[8] }))}\\n${icsText((region ? "資料來源 " + region.agency : t("資料來源：臺北市資料大平臺")))}`,
    "BEGIN:VALARM",
    `TRIGGER:-PT${lead}M`,
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsText(t("{emoji} {label}車 {m} 分鐘後到 {addr}", { emoji: type.emoji, label: type.label, m: lead, addr: s[0] }))}`,
    "END:VALARM",
    "END:VEVENT"
  ].join("\r\n");
}
function downloadICS() {
  const s = selStop;
  if (!s || hasUnconfirmedSchedule(s)) return;
  const prefs = getCalPrefs();
  if (region) prefs.types = prefs.types.filter(id => TYPES.some(type => type.id === id && s[type.idx].includes("1")));
  const events = TYPES.filter(t => prefs.types.includes(t.id)).map(t => makeEvent(s, t, prefs.lead)).filter(Boolean);
  if (!events.length) { alert(t("請先在「提醒設定」勾選至少一個項目。")); return; }
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//tpe-trash-countdown//TW",
    "CALSCALE:GREGORIAN",
    "BEGIN:VTIMEZONE", "TZID:Asia/Taipei",
    "BEGIN:STANDARD", "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0800", "TZOFFSETTO:+0800", "TZNAME:CST",
    "END:STANDARD", "END:VTIMEZONE",
    ...events,
    "END:VCALENDAR"
  ].join("\r\n");
  const blob = new Blob([ics.split("\r\n").map(foldICS).join("\r\n") + "\r\n"], { type: "text/calendar;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${t("垃圾車提醒")}-${s[0]}.ics`;
  a.click();
  toast(t("日曆檔下載好了！匯入後，這件事就可以放心交給手機記 📅"), 6000);
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ===== Google 日曆連結（Android 不必匯入 .ics）=====
// 同一組收運日的項目合併成一個事件；收運日不同時各給一個按鈕
function gcalLinks(s = selStop, prefs = getCalPrefs()) {
  if (!s || hasUnconfirmedSchedule(s)) return [];
  const groups = new Map();
  for (const t of TYPES.filter(t => prefs.types.includes(t.id))) {
    if (!s[t.idx].includes("1")) continue;
    if (!groups.has(s[t.idx])) groups.set(s[t.idx], []);
    groups.get(s[t.idx]).push(t);
  }
  return [...groups].map(([flags, types]) => {
    const start = nextOccur(s, types[0].idx);
    const end = new Date(start.getTime() + eventDuration(s));
    const title = types.length === 1 ? t("{emoji} {label}車來了－{addr}", { emoji: types[0].emoji, label: types[0].label, addr: s[0] }) : t("🚛 垃圾車來了（{labels}）－{addr}", { labels: types.map(x => x.label).join("・"), addr: s[0] });
    const params = new URLSearchParams({
      action: "TEMPLATE", text: title,
      dates: `${icsDate(start)}/${icsDate(end)}`, ctz: "Asia/Taipei",
      recur: `RRULE:FREQ=WEEKLY;BYDAY=${byDay(s, flags)}`,
      location: `${selectedData.city}${s[1]} ${s[0]}`,
      details: `${t("表定時間 {time}（{route}）", { time: scheduleRange(s), route: s[8] })}\n${(region ? "資料來源 " + region.agency : t("資料來源：臺北市資料大平臺"))}\nhttps://tpe-trash-countdown.sectools.tw/${region ? region.slug + "/" : ""}`
    });
    return { label: types.length === 1 && groups.size > 1 ? types[0].label : "", url: `https://calendar.google.com/calendar/render?${params}` };
  });
}
function renderGcal() {
  const box = $("gcal");
  if (!box) return;
  box.innerHTML = gcalLinks().map(l =>
    `<a class="btn gcal" href="${esc(l.url)}" target="_blank" rel="noopener" >${icon("gcal")}${esc(t("加到 Google 日曆"))}${l.label ? esc(t("（{label}）", { label: l.label })) : ""}</a>`).join("");
}

if (region) {
  $("detail").addEventListener("click", async event => {
    const button = event.target.closest("[data-district]");
    if (!button || !region.useful() || !cityNames.includes(button.dataset.district)) return;
    resetSelection();
    $("city").value = button.dataset.district;
    await loadCity(button.dataset.district);
    reveal($("lookup"), $("city"));
  });
}
init().catch(() => {
  if (region) { region.suspend(); return; }
  $("stops").innerHTML = `<div class="hint">${esc(t("資料載入失敗，請檢查網路。"))}<br><button class="btn map" onclick="location.reload()">${esc(t("重新載入"))}</button></div>`;
});

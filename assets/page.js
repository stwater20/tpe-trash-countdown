// 區、里、道路頁的收運日摘要。日期固定為台北時區，24:xx 仍用前一收運日的班表。
(function () {
  const main = document.querySelector("main[data-week]");
  if (!main) return;
  const week = JSON.parse(main.dataset.week);
  const total = Number(main.dataset.count);
  const WD = "日一二三四五六";
  const types = ["一般垃圾", "資源回收", "廚餘"];
  const toMin = t => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const tomorrow = document.getElementById("tomorrow");
  const today = document.getElementById("today");
  const filter = document.getElementById("filter");
  const jump = document.getElementById("jumpNext");
  const list = document.querySelector(".stop-list");
  // 相對於共用腳本定位，兼容區、里兩種深度及部署子目錄。
  const statusUrl = new URL("../data/index.status.json", document.currentScript.src);
  const { district, digest } = main.dataset;
  let expires = 0, checking = null, notice = "";
  const usable = () => Date.now() < expires;
  const shift = (date, days) => new Date(+date + days * 86400000);
  const special = date => window.Spring2027?.special("", date);

  function daySummary(date, label, nowMin) {
    const day = date.getUTCDay();
    const mode = special(date);
    const { counts, first, last, end } = week[day];
    const title = label + "（週" + WD[day] + "）";
    const overnight = week[(day + 6) % 7].end;
    const ongoing = !special(shift(date, -1)) && overnight.startsWith("24:") && (nowMin == null || nowMin < toMin(overnight) - 1440);
    const carry = ongoing ? "前一晚班次延續至凌晨 " + overnight.replace("24:", "00:") + "。" : "";
    if (mode === "extra") return title + window.Spring2027.note("", date) + carry;
    if (mode === "closed" || !first || (nowMin != null && nowMin >= toMin(end) && nowMin > toMin(last))) {
      let next = "";
      if (nowMin != null) {
        for (let offset = 1; offset <= 14; offset++) {
          const candidate = shift(date, offset);
          const w = candidate.getUTCDay(), service = special(candidate);
          if (service === "closed") continue;
          const when = (candidate.getUTCMonth() + 1) + "/" + candidate.getUTCDate() + "（週" + WD[w] + "）";
          if (service === "extra") {
            next = "台北市 " + when + " 加班收運，請查春節公告。";
            break;
          }
          if (week[w].first) {
            next = "下個表定收運日為 " + when + "。";
            break;
          }
        }
      }
      const state = mode === "closed" ? "春節停收。" : first ? "表定班次已結束。" : ongoing ? "沒有例行班次。" : "停收。";
      return title + state + carry + next;
    }
    const names = types.map((name, i) => {
      if (!counts[i]) return "";
      if (i === 1 && day !== 0 && day !== 3) name += day === 1 || day === 5 ? "平面類" : "立體類";
      return name;
    }).filter(Boolean);
    const hours = first === last ? first : first + "～" + last;
    const mixed = counts.some(n => n > 0 && n < total);
    const services = (names.length < types.length ? "僅收" : "收") + names.join("、") + "。";
    return title + "有收運，表定 " + hours + " 抵達。" + services + (mixed ? "部分班次的收運日或項目不同。" : "") + carry;
  }

  const rows = [...document.querySelectorAll("table.stops tbody tr")].map(tr => {
    const times = tr.cells[0].querySelectorAll("span");
    const start = toMin(times[0].textContent);
    const address = tr.cells[1].textContent;
    const [village, route] = [...tr.cells[2].querySelectorAll("span")].map(el => el.textContent);
    return {
      tr, start, end: times[1] ? toMin(times[1].textContent) : null,
      days: tr.dataset.days.split(" "),
      key: TrashAddress.key("台北市", district, { address, village, route })
    };
  });

  // 只在表定停靠中或今天仍有班次時提示，不把已過站的班次當成下一班。
  let target;
  function markNext(date, nowMin, verified) {
    if (!jump) return;
    const day = date.getUTCDay(), mode = special(date);
    const previousService = !special(shift(date, -1));
    list.querySelectorAll(".next").forEach(tr => {
      tr.classList.remove("next");
      tr.querySelector(".badge").remove();
    });
    let next = Infinity, shown = 0, unconfirmed = 0;
    const active = [];
    for (const row of rows) {
      if (row.tr.hidden) continue;
      shown++;
      if (row.tr.hasAttribute("data-unconfirmed")) {
        unconfirmed++;
        continue;
      }
      if (!verified) continue;
      const end = Math.max(row.start + 1, row.end);
      const yesterday = (day + 6) % 7;
      const previous = previousService && end > 1440 + nowMin && row.days.some(flags => flags[yesterday] === "1");
      if (!previous && mode) continue;
      const weekday = previous ? yesterday : day;
      const arriving = row.start - (previous ? 1440 : 0);
      if (nowMin >= end - (previous ? 1440 : 0)) continue;
      const items = types.filter((_, i) => row.days[i][weekday] === "1");
      if (!items.length) continue;
      if (arriving > nowMin) next = Math.min(next, arriving);
      active.push({ row, arriving, items });
    }
    target = null;
    for (const { row, arriving, items } of active) {
      if (arriving > nowMin && arriving !== next) continue;
      const atStop = arriving <= nowMin;
      const badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = atStop ? (row.end > row.start ? "表定停靠" : "表定抵達") : "下一班";
      if (items.length !== types.length) badge.textContent += "\n僅" + items.join("、");
      row.tr.classList.add("next");
      row.tr.cells[0].append(badge);
      if (!target || (atStop && !target.active)) {
        target = { tr: row.tr, active: atStop, label: badge.textContent.split("\n")[0] + " " + row.tr.cells[0].firstChild.textContent };
      }
    }
    jump.hidden = !target;
    if (target) jump.textContent = target.label + " ↓";
    const count = document.getElementById("filterCount");
    const label = filter.value.trim() ? "符合 " + shown + " 班" : "共 " + rows.length + " 班";
    const text = !shown || target ? label : label + (!verified ? " · 班表待確認" :
      mode === "extra" ? " · 加班收運，以下僅列平日班表" : mode === "closed" ? " · 春節停收" :
      unconfirmed ? " · 部分收運項目待確認" : " · 今天已無表定班次");
    if (count.textContent !== text) count.textContent = text;
  }

  function refresh() {
    const verified = usable();
    const date = new Date(Date.now() + 8 * 3600000);
    const day = date.getUTCDay(), nowMin = date.getUTCHours() * 60 + date.getUTCMinutes();
    for (const [element, label, d, min] of [[today, "今天", date, nowMin], [tomorrow, "明天", shift(date, 1), null]]) {
      if (!element) continue;
      const text = verified ? daySummary(d, label, min) : (notice || "正在確認今天的班次…");
      if (element.textContent !== text) element.textContent = text;
      element.hidden = !verified && element === tomorrow;
      element.toggleAttribute("data-nosnippet", !verified);
      element.classList.toggle("warn", !verified && !!notice);
    }
    document.querySelectorAll("table.week tr[data-wd]").forEach(tr => {
      tr.classList.toggle("now", verified && !special(date) && Number(tr.dataset.wd) === day);
    });
    markNext(date, nowMin, verified);
  }

  // 只有本頁使用的區檔仍與最新同步相符，才標出下一班。搜尋永遠保留。
  function pause(message = "目前無法確認最新班表。以下時刻表僅供參考，連線後請重新整理。") {
    expires = 0;
    checking?.abort();
    checking = null;
    notice = message;
    refresh();
  }
  async function verify() {
    if (document.hidden || checking) return;
    if (navigator.onLine === false || !window.Spring2027) return pause();
    const request = checking = new AbortController();
    const timeout = setTimeout(() => request.abort(), 10000);
    try {
      const response = await fetch(statusUrl + "?check=" + Math.floor(Date.now() / 60000),
        { cache: "no-store", signal: request.signal });
      const stamp = response.ok && await response.json();
      if (checking !== request) return;
      const checked = Date.parse(stamp.checked), end = Date.parse(stamp.expires);
      if (stamp.ok !== true || !(checked <= Date.now() + 300000 && end > checked &&
          end > Date.now() && end - checked <= 9 * 86400000) || !/^[a-f0-9]{64}$/.test(digest)) return pause();
      if (stamp.files?.[district] !== digest) return pause("本頁與最新班表不符，請重新整理。以下時刻表僅供參考。");
      expires = end;
      notice = "";
      checking = null;
      refresh();
    } catch {
      if (checking === request) pause();
    } finally { clearTimeout(timeout); }
  }
  if (filter) {
    const search = filter.closest(".stop-search");
    const clear = document.getElementById("clearFilter");
    const back = document.getElementById("backToSearch");
    const empty = document.getElementById("filterEmpty");
    search.hidden = jump.parentElement.hidden = back.hidden = false;
    let query;
    function applyFilter() {
      if (query === filter.value) return;
      query = filter.value;
      const terms = TrashAddress.terms(query);
      let shown = 0;
      for (const { tr, key } of rows) {
        const hide = !terms.every(term => key.includes(term));
        if (tr.hidden !== hide) tr.hidden = hide;
        if (!tr.hidden) shown++;
      }
      clear.hidden = !query;
      empty.hidden = shown > 0;
      list.hidden = !shown;
      list.scrollTop = 0;
      refresh();
    }

    function reveal(element) {
      const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
      element.scrollIntoView({ block: "start", behavior });
    }
    function clearSearch() {
      filter.value = "";
      applyFilter();
      filter.focus({ preventScroll: true });
    }
    // 先定位表格內的班次，再移動整頁，避免巢狀捲動把目標藏到固定表頭下方。
    jump.addEventListener("click", () => {
      if (!usable()) return pause();
      if (!target) return;
      target.tr.querySelector("a").focus({ preventScroll: true });
      const header = list.querySelector("thead").getBoundingClientRect();
      list.scrollTop += target.tr.getBoundingClientRect().top - header.bottom;
      const fullHeight = list.getBoundingClientRect().bottom - search.getBoundingClientRect().top;
      reveal(fullHeight + 24 <= window.innerHeight ? search : list);
    });
    back.addEventListener("click", () => {
      filter.focus({ preventScroll: true });
      reveal(search);
    });
    clear.addEventListener("click", clearSearch);
    // 手機鍵盤展開前就把搜尋欄和第一筆結果一起帶到視窗內。
    filter.addEventListener("click", () => {
      if (matchMedia("(pointer: coarse)").matches && search.getBoundingClientRect().top > innerHeight / 3) {
        reveal(search);
      }
    });
    filter.addEventListener("keydown", event => {
      if (event.isComposing) return;
      if (event.key === "Escape" && filter.value) {
        event.preventDefault();
        clearSearch();
      } else if (event.key === "Enter" && !list.hidden) {
        event.preventDefault();
        list.focus({ preventScroll: true });
        reveal(search);
      }
    });
    filter.addEventListener("input", applyFilter);
    applyFilter();
    window.addEventListener("pageshow", applyFilter);
    if (location.hash === "#filter") search.scrollIntoView({ block: "start" });
  } else refresh();

  // 開著頁面等垃圾車時跨分鐘及跨午夜也要更新。
  function tick() {
    window.setTimeout(() => { refresh(); tick(); }, 60000 - Date.now() % 60000);
  }
  tick();
  const resume = () => {
    if (document.hidden) return;
    refresh();
    verify();
  };
  document.addEventListener("visibilitychange", resume);
  window.addEventListener("pageshow", event => { if (event.persisted) resume(); });
  window.addEventListener("offline", () => pause());
  window.addEventListener("online", verify);
  setInterval(() => { if (expires && !usable()) pause(); }, 1000);
  setInterval(verify, 15 * 60000);
  verify();
})();

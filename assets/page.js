// 區、里、道路及今日頁共用收運日摘要。日期固定為台北時區，24:xx 仍用前一收運日的班表。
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

  function daySummary(day, label, nowMin) {
    const { counts, first, last, end } = week[day];
    const title = label + "（週" + WD[day] + "）";
    const overnight = week[(day + 6) % 7].end;
    const ongoing = overnight.startsWith("24:") && (nowMin == null || nowMin < toMin(overnight) - 1440);
    const carry = ongoing ? "前一晚班次延續至凌晨 " + overnight.replace("24:", "00:") + "。" : "";
    if (!first || (nowMin != null && nowMin >= toMin(end) && nowMin > toMin(last))) {
      let next = "";
      if (nowMin != null) {
        for (let offset = 1; offset <= 7; offset++) {
          const w = (day + offset) % 7;
          if (week[w].first) {
            next = "下個收運日為週" + WD[w] + "。";
            break;
          }
        }
      }
      const state = first ? "表定班次已結束。" : ongoing ? "沒有例行班次。" : "停收。";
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

  // 支援台／臺、全形數字與國字地址，如「復興南路一段 １３２號」。
  const numbers = { "〇":0, "零":0, "一":1, "二":2, "兩":2, "三":3, "四":4, "五":5, "六":6, "七":7, "八":8, "九":9 };
  function cnNumber(s) {
    if (!/[十百千]/.test(s)) return [...s].map(c => numbers[c]).join("");
    const units = { "千":1000, "百":100, "十":10 };
    let total = 0, cur = 0;
    for (const c of s) {
      if (units[c]) { total += (cur || 1) * units[c]; cur = 0; }
      else cur = numbers[c];
    }
    return String(total + cur);
  }
  const norm = s => s.normalize("NFKC").toLowerCase().replace(/臺/g, "台").replace(/\s+/g, "")
    .replace(/[〇零一二兩三四五六七八九十百千]+(?=[段巷弄號樓鄰])/g, cnNumber);
  const rows = [...document.querySelectorAll("table.stops tbody tr")].map(tr => {
    const times = tr.cells[0].querySelectorAll("span");
    const start = toMin(times[0].textContent);
    const address = tr.cells[1].textContent;
    const prefix = tr.cells[1].querySelector(".city")?.textContent || "";
    const [village, route] = [...tr.cells[2].querySelectorAll("span")].map(el => el.textContent);
    return {
      tr, start, end: times[1] ? toMin(times[1].textContent) : null,
      days: tr.dataset.days.split(" "),
      key: norm([address, prefix + village + address.slice(prefix.length), route].join("|"))
    };
  });

  // 只在表定停靠中或今天仍有班次時提示，不把已過站的班次當成下一班。
  let target;
  function markNext(day, nowMin) {
    if (!jump) return;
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
      const end = Math.max(row.start + 1, row.end);
      const yesterday = (day + 6) % 7;
      const previous = end > 1440 + nowMin && row.days.some(flags => flags[yesterday] === "1");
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
    const text = !shown || target ? label : label + (unconfirmed ? " · 部分收運項目待確認" : " · 今天已無表定班次");
    if (count.textContent !== text) count.textContent = text;
  }

  function refresh() {
    const date = new Date(Date.now() + 8 * 3600000);
    const day = date.getUTCDay(), nowMin = date.getUTCHours() * 60 + date.getUTCMinutes();
    for (const [element, label, d, min] of [[today, "今天", day, nowMin], [tomorrow, "明天", (day + 1) % 7, null]]) {
      if (!element) continue;
      const text = daySummary(d, label, min);
      if (element.textContent !== text) element.textContent = text;
      element.hidden = false;
    }
    document.querySelectorAll("table.week tr[data-wd]").forEach(tr => {
      tr.classList.toggle("now", Number(tr.dataset.wd) === day);
    });
    markNext(day, nowMin);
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
      const terms = query.split(/\s+/).map(norm).filter(Boolean);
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
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
})();

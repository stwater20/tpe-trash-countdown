(() => {
  const get = id => document.getElementById(id);
  const week = "日一二三四五六";
  const types = ["停收", "平面", "立體", "停收", "立體", "平面", "立體"];
  const day = 86400000;
  const today = () => new Date(Math.floor((Date.now() + 8 * 3600000) / day) * day);
  const label = d => (d.getUTCMonth() + 1) + "/" + d.getUTCDate() + "（週" + week[d.getUTCDay()] + "）";
  const nextDay = (date, days) => {
    const next = new Date(date.getTime() + day);
    while (!days.includes(String(next.getUTCDay()))) next.setUTCDate(next.getUTCDate() + 1);
    return label(next);
  };

  if (get("month")) {
    const dates = get("dates");
    let selected = today();
    function select(date) {
      selected = date;
      dates.querySelectorAll("button").forEach(btn => btn.setAttribute("aria-pressed", +btn.value === +date));
      const type = types[date.getUTCDay()];
      const summary = type === "停收" ? "例行停收" : "收一般垃圾、廚餘與" + type + "類回收物";
      get("selection").textContent = label(date) + summary + "。下一個例行收運日為 " + nextDay(date, "12456") + "。";
    }
    function show(date) {
      const year = date.getUTCFullYear(), month = date.getUTCMonth();
      get("monthTitle").textContent = year + " 年 " + (month + 1) + " 月";
      dates.replaceChildren();
      for (const name of week) {
        const span = document.createElement("span");
        span.textContent = name;
        dates.append(span);
      }
      const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
      for (let n = 1; n <= last; n++) {
        const current = new Date(Date.UTC(year, month, n));
        const wd = current.getUTCDay();
        const btn = document.createElement("button");
        if (n === 1) btn.style.gridColumnStart = wd + 1;
        if (+current === +today()) btn.setAttribute("aria-current", "date");
        if (types[wd] === "停收") btn.className = "rest";
        btn.setAttribute("aria-label", label(current) + types[wd]);
        btn.value = +current;
        btn.append(String(n), document.createElement("small"));
        btn.lastChild.textContent = types[wd];
        btn.onclick = () => select(current);
        dates.append(btn);
      }
      select(date);
    }
    const step = delta => show(new Date(Date.UTC(selected.getUTCFullYear(), selected.getUTCMonth() + delta, 1)));
    get("prev").onclick = () => step(-1);
    get("next").onclick = () => step(1);
    get("resetMonth").onclick = () => show(today());
    show(selected);
    get("month").hidden = false;
  }

  if (get("item")) {
    const groups = [...get("materials").children];
    function search() {
      const now = today(), kind = types[now.getUTCDay()];
      get("kindToday").textContent = "今天 " + label(now) + (kind === "停收" ? "例行停收。" : "回收" + kind + "類。");
      get("kindToday").hidden = false;
      const term = get("item").value.trim();
      const matches = [];
      for (const group of groups) {
        const { days, kind } = group.dataset;
        const items = group.querySelector("p").textContent.split("、").filter(name => name.includes(term));
        group.hidden = !items.length;
        if (items.length && term) {
          const date = days.includes(String(now.getUTCDay())) ? "今天" : nextDay(now, days);
          matches.push(items.join("、") + "屬於" + kind + "類，例行回收日為" + date + "。");
        }
      }
      get("answer").textContent = !term ? "" : matches.join(" ") || "常見品項中沒有符合的結果。請縮短品名，或向環保局確認。";
    }
    get("item").oninput = search;
    search();
    document.addEventListener("visibilitychange", search);
  }

  if (get("reminder")) {
    const key = "tpe-trash-cal";
    const checks = [...get("reminder").querySelectorAll("input")];
    try {
      const prefs = JSON.parse(localStorage.getItem(key));
      if ([5, 10, 15, 30].includes(prefs?.lead)) get("lead").value = prefs.lead;
      if (Array.isArray(prefs?.types)) checks.forEach(el => { el.checked = prefs.types.includes(el.value); });
    } catch { /* 無痕模式仍可在首頁設定 */ }
    get("reminder").onsubmit = e => {
      e.preventDefault();
      const types = checks.filter(el => el.checked).map(el => el.value);
      if (!types.length) { get("feedback").textContent = "請至少選擇一個項目。"; return; }
      try {
        localStorage.setItem(key, JSON.stringify({ lead: +get("lead").value, types }));
        location.href = "../";
      } catch {
        get("feedback").textContent = "此瀏覽器無法儲存偏好，請回首頁選清運點後設定。";
      }
    };
  }
})();

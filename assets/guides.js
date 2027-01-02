(() => {
  const get = id => document.getElementById(id);
  const week = "日一二三四五六";
  const types = ["停收", "平面", "立體", "停收", "立體", "平面", "立體"];
  const day = 86400000;
  const unavailable = "暫時無法確認假日異動，請重新整理或查環保局公告。";
  const today = () => new Date(Math.floor((Date.now() + 8 * 3600000) / day) * day);
  const label = d => (d.getUTCMonth() + 1) + "/" + d.getUTCDate() + "（週" + week[d.getUTCDay()] + "）";
  const special = date => window.Spring2027?.special("", date);
  const service = date => {
    const mode = special(date);
    if (mode === "extra") return "加班";
    if (mode === "closed") return "停收";
    return types[date.getUTCDay()];
  };
  // 春節加班時平面、立體與其他類回收物均收運。
  const collects = (date, days) => {
    const mode = special(date);
    return mode === "extra" || (!mode && days.includes(String(date.getUTCDay())));
  };
  const nextDay = (date, days) => {
    const next = new Date(date.getTime() + day);
    while (!collects(next, days)) next.setUTCDate(next.getUTCDate() + 1);
    return label(next);
  };
  const summary = date => {
    const kind = service(date);
    if (kind === "加班") return window.Spring2027.note("", date);
    if (kind === "停收") return special(date) ? "春節停收。" : "例行停收。";
    return "收一般垃圾、廚餘與" + kind + "類回收物。";
  };

  function onNewDay(refresh) {
    let displayed = today();
    const check = () => {
      const now = today();
      if (+now !== +displayed) {
        refresh(displayed, now);
        displayed = now;
      }
    };
    setInterval(check, 60000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", check);
  }

  if (get("month")) {
    if (!window.Spring2027) {
      get("month").textContent = unavailable;
      get("month").hidden = false;
      return;
    }
    const dates = get("dates");
    let selected = today();
    function select(date) {
      selected = date;
      dates.querySelectorAll("button").forEach(btn => btn.setAttribute("aria-pressed", +btn.value === +date));
      get("selection").textContent = label(date) + summary(date) + "下一個收運日為 " + nextDay(date, "12456") + "。";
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
        const type = service(current);
        if (type === "停收") btn.className = "rest";
        btn.setAttribute("aria-label", label(current) + type);
        btn.value = +current;
        btn.append(String(n), document.createElement("small"));
        btn.lastChild.textContent = type;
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
    onNewDay((previous, now) => show(+selected === +previous ? now : selected));
  }

  if (get("item")) {
    const groups = [...get("materials").children];
    function search() {
      const now = today(), kind = service(now);
      get("kindToday").textContent = !window.Spring2027 ? unavailable : "今天 " + label(now) +
        (kind === "停收" || kind === "加班" ? summary(now) : "回收" + kind + "類。");
      get("kindToday").hidden = false;
      const term = get("item").value.trim();
      const matches = [];
      for (const group of groups) {
        const { days, kind } = group.dataset;
        const items = group.querySelector("p").textContent.split("、").filter(name => name.includes(term));
        group.hidden = !items.length;
        if (items.length && term) {
          const date = window.Spring2027 && (collects(now, days) ? "今天" : nextDay(now, days));
          matches.push(items.join("、") + "屬於" + kind + "類" + (date ? "，可回收日為" + date : "") + "。");
        }
      }
      get("answer").textContent = !term ? "" : matches.join(" ") || "常見品項中沒有符合的結果。請縮短品名，或向環保局確認。";
    }
    get("item").oninput = search;
    search();
    onNewDay(search);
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

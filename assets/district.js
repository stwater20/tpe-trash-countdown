// District timetables use the same verified rows as the full city lookup.
(() => {
  const feed = window.RegionalSchedule;
  const el = id => document.getElementById(id);
  const area = document.querySelector("main").dataset.district;
  const query = el("areaQuery"), material = el("material"), list = el("areaResults");
  const places = document.querySelector(".places");
  const labels = { 5: "一般垃圾", 6: "資源回收", 7: "廚餘" };
  const types = [5, 6, 7], week = "日一二三四五六";
  const dayMs = 86400000;
  const today = () => Math.floor((Date.now() + 8 * 3600000) / dayMs);
  const clock = t => t.startsWith("24:") ? "隔日 00:" + t.slice(3) : t;
  let rows, matches, offset, selected = null, current, currentDate;
  function node(tag, text) {
    const item = document.createElement(tag);
    item.textContent = text;
    return item;
  }
  function more() {
    if (!feed.useful()) return feed.suspend();
    const day = selected ?? current;
    const start = offset;
    for (const { stop } of matches.slice(start, start + 30)) {
      const a = document.createElement("a");
      const key = [area, stop[1], feed.stopKey(stop)].join("~");
      a.href = feed.slug + "/#" + encodeURIComponent(key);
      const block = document.createElement("span");
      block.append(node("b", stop[0]), node("small", [stop[1], stop[8]].filter(Boolean).join(" · ")));
      const time = node("time", clock(stop[2]));
      if (stop[9] && stop[9] !== stop[2]) time.append(node("small", "至 " + clock(stop[9])));
      const items = types.filter(i => stop[i][day] === "1").map(i => labels[i]);
      block.append(node("em", items.join(" · ")));
      a.append(time, block);
      list.append(a);
      offset++;
    }
    el("more").hidden = offset >= matches.length;
    if (start) list.children[start]?.focus({ preventScroll: true });
  }
  function render() {
    if (!feed.useful()) return feed.suspend();
    currentDate = today();
    current = new Date(currentDate * dayMs).getUTCDay();
    const day = selected ?? current;
    const filter = material.value ? [Number(material.value)] : types;
    const terms = TrashAddress.terms(query.value);
    for (const button of places.children) {
      button.setAttribute("aria-pressed", button.textContent === query.value.trim());
    }
    const subset = rows.filter(row => terms.every(t => row.key.includes(t)));
    // Each weekday tab represents its next occurrence, including today.
    const dates = Array.from({ length: 7 }, (_, d) => new Date((currentDate + (d + 7 - current) % 7) * dayMs));
    const exceptions = dates.map(date => feed.serviceException(date));
    const special = dates.map(date => window.Spring2027?.special(feed.slug, date));
    const change = { extra: "加班", early: "提前", fixed: "定點", closed: "停收" };
    const perDay = Array.from({ length: 7 }, (_, d) => exceptions[d] ? [] : subset.filter(row =>
      filter.some(i => row.stop[i][d] === "1")));
    matches = perDay[day];
    for (const button of el("days").children) {
      const d = Number(button.value);
      button.setAttribute("aria-pressed", day === d);
      button.setAttribute("aria-label", "週" + week[d] + "，" + (exceptions[d] || perDay[d].length + " 班"));
      button.firstChild.textContent = d === current ? "今天" : "週" + week[d];
      button.lastChild.textContent = change[special[d]] || perDay[d].length.toLocaleString("zh-TW");
    }
    el("dayLead").textContent = "週" + week[day] + " · " + (exceptions[day] || matches.length.toLocaleString("zh-TW") + " 班表定收運");
    list.replaceChildren();
    offset = 0;
    if (!matches.length) {
      const message = special[day] && window.Spring2027.note(feed.slug, dates[day]);
      list.append(node("p", message || (exceptions[day] ? "這天暫停沿街收運。" : "這天沒有符合條件的已確認班次。")));
      const next = [1,2,3,4,5,6].map(i => (i + day) % 7).find(d => dates[d] > dates[day] && perDay[d].length);
      if (next !== undefined) {
        const button = node("button", "查看週" + week[next] + "的班次");
        button.onclick = () => { selected = next; render(); el("dayLead").focus({ preventScroll: true }); };
        list.append(button);
      } else if (!exceptions[day]) list.append(node("p", "試試其他路名，或重設篩選條件。"));
    }
    more();
  }

  async function init() {
    await feed.load();
    const stops = feed.districts.get(area);
    if (!stops?.some(stop => !stop[10])) return feed.suspend("這個地區的收運日尚未確認");
    rows = stops.filter(stop => !stop[10]).map(stop => ({
      stop, key: TrashAddress.forStop(feed.name, area, stop)
    })).sort((a,b) => a.stop[2].localeCompare(b.stop[2]));
    for (const i of types) {
      if (rows.some(({stop}) => stop[i].includes("1"))) material.add(new Option(labels[i], String(i)));
    }
    for (const d of [1,2,3,4,5,6,0]) {
      const button = document.createElement("button");
      button.value = d;
      button.append(node("span", ""), node("b", ""));
      button.onclick = () => { selected = d; render(); };
      el("days").append(button);
    }
    places.querySelectorAll("button").forEach(button => {
      const terms = TrashAddress.terms(button.textContent);
      if (!rows.some(row => terms.every(term => row.key.includes(term)))) return button.remove();
      button.onclick = () => {
        query.value = button.getAttribute("aria-pressed") === "true" ? "" : button.textContent;
        render();
      };
    });
    query.oninput = material.onchange = render;
    el("more").onclick = more;
    el("resetArea").onclick = () => {
      query.value = material.value = "";
      selected = null;
      render();
    };
    render();
    const refresh = () => {
      if (!feed.useful()) return feed.suspend();
      if (today() !== currentDate) render();
    };
    setInterval(refresh, feed.slug === "taichung" ? 1000 : 15000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
    addEventListener("pageshow", refresh);
    try { localStorage.setItem("tpe-trash-stamp/" + feed.slug, "1"); } catch {}
  }
  if (feed) init().catch(() => feed.suspend());
  else el("syncNote").textContent = "無法核對班表，請先查官方班表。";
})();

// District timetables use the same verified rows as the full city lookup.
(() => {
  const feed = window.RegionalSchedule;
  const el = id => document.getElementById(id);
  const area = document.querySelector("main").dataset.district;
  const query = el("areaQuery"), material = el("material"), list = el("areaResults");
  const labels = { 5: "一般垃圾", 6: "資源回收", 7: "廚餘" };
  const types = [5, 6, 7], week = "日一二三四五六";
  const today = () => new Date(Date.now() + 8 * 3600000).getUTCDay();
  const clean = s => s.normalize("NFKC").toLowerCase().replace(/臺/g, "台").replace(/\s+/g, "")
    .replace(/[一二三四五六七八九](?=段)/g, n => "一二三四五六七八九".indexOf(n) + 1);
  const clock = t => t.startsWith("24:") ? "隔日 00:" + t.slice(3) : t;
  let rows, matches, offset, selected = null, current;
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
    current = today();
    const day = selected ?? current;
    const filter = material.value ? [Number(material.value)] : types;
    const terms = query.value.trim().split(/\s+/).map(clean);
    const subset = rows.filter(row => terms.every(t => row.key.includes(t)));
    const perDay = Array.from({ length: 7 }, (_, d) => subset.filter(row =>
      filter.some(i => row.stop[i][d] === "1")));
    matches = perDay[day];
    for (const button of el("days").children) {
      const d = Number(button.value);
      button.setAttribute("aria-pressed", day === d);
      button.setAttribute("aria-label", "週" + week[d] + "，" + perDay[d].length + " 班");
      button.firstChild.textContent = d === current ? "今天" : "週" + week[d];
      button.lastChild.textContent = perDay[d].length.toLocaleString("zh-TW");
    }
    el("dayLead").textContent = "週" + week[day] + " · " + matches.length.toLocaleString("zh-TW") + " 班表定收運";
    list.replaceChildren();
    offset = 0;
    if (!matches.length) {
      list.append(node("p", "這天沒有符合條件的已確認班次。"));
      const next = [1,2,3,4,5,6].map(i => (i + day) % 7).find(d => perDay[d].length);
      if (next !== undefined) {
        const button = node("button", "查看週" + week[next] + "的班次");
        button.onclick = () => { selected = next; render(); el("dayLead").focus({ preventScroll: true }); };
        list.append(button);
      } else list.append(node("p", "試試其他路名，或重設篩選條件。"));
    }
    more();
  }

  async function init() {
    await feed.load();
    const stops = feed.districts.get(area);
    if (!stops?.some(stop => !stop[10])) return feed.suspend("這個地區的收運日尚未確認");
    rows = stops.filter(stop => !stop[10]).map(stop => ({
      stop, key: clean([feed.name, area, stop[0], stop[1], stop[8]].join("|"))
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
    document.querySelectorAll(".places button").forEach(button => {
      if (!rows.some(row => row.key.includes(clean(button.textContent)))) return button.remove();
      button.onclick = () => { query.value = button.textContent; render(); };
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
      if (today() !== current) render();
    };
    setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
    addEventListener("pageshow", refresh);
    try { localStorage.setItem("tpe-trash-stamp/" + feed.slug, "1"); } catch {}
  }
  if (feed) init().catch(() => feed.suspend());
  else el("syncNote").textContent = "無法核對班表，請先查官方班表。";
})();

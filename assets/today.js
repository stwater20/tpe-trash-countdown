// Taipei service days can extend past midnight. A 24:xx stop still belongs to yesterday.
(() => {
  const el = id => document.getElementById(id);
  const plans = JSON.parse(el("daily").dataset.plans);
  const digests = JSON.parse(el("daily").dataset.digests);
  const weekdays = "日一二三四五六";
  const area = el("area");
  const dayMs = 86400000;
  const special = date => window.Spring2027?.special("", date);
  let expires = 0, verifying = false, lastRender = "";

  const minutes = clock => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
  const time = clock => clock.startsWith("24:") ? "隔日 00:" + clock.slice(3) : clock;
  const range = run => run.first === run.last ? time(run.first) : time(run.first) + " – " + time(run.last);
  const stamp = date => (date.getUTCMonth() + 1) + "/" + date.getUTCDate() + "（週" + weekdays[date.getUTCDay()] + "）";
  function recycling(day, detailed) {
    if (day === 1 || day === 5) return detailed ? "平面類回收（紙類、乾淨舊衣）" : "平面類回收";
    if ([2, 4, 6].includes(day)) return detailed ? "立體類回收（瓶罐、紙容器）" : "立體類回收";
    return "資源回收";
  }
  function pause() {
    expires = 0;
    lastRender = "";
    el("dayPlan").hidden = true;
    el("unavailable").hidden = false;
    area.value = "";
    updateLinks();
    document.querySelector("tr.now")?.classList.remove("now");
  }
  function updateLinks() {
    const district = area.value;
    el("timetable").href = district ? "../" + encodeURIComponent(district) + "/" : "../";
    el("timetable").querySelector("span").textContent = district ? "查" + district + "各站時間" : "查我家垃圾車時間";
    el("areaMap").href = "../?map=1" + (district ? "#" + encodeURIComponent(district) : "");
  }
  function render() {
    if (!expires) return;
    const now = Date.now();
    if (now >= expires) return pause();
    const date = new Date(now + 8 * 3600000);
    const day = date.getUTCDay(), next = (day + 1) % 7;
    const mode = special(date), nextDate = new Date(+date + dayMs), nextMode = special(nextDate);
    const minute = date.getUTCHours() * 60 + date.getUTCMinutes();
    const week = plans[area.value], run = week[day], tomorrow = week[next];
    const yesterdayEnd = week[(day + 6) % 7].end;
    const carry = !special(new Date(+date - dayMs)) && yesterdayEnd.startsWith("24:") && minute < minutes(yesterdayEnd) - 1440;
    const ended = !mode && !!run.first && minute >= minutes(run.end) && minute > minutes(run.last);
    const key = [area.value, date.toISOString().slice(0, 10), carry, ended].join("/");
    if (key === lastRender) return;
    lastRender = key;
    const off = mode ? mode === "closed" : !run.first;
    el("dayPlan").classList.toggle("no-service", off || ended);
    el("dateLabel").textContent = stamp(date);
    el("serviceState").textContent = mode === "extra" ? "今天加班收運" : mode === "closed" ? "今天春節停收" :
      off ? "今天例行停收" : ended ? "今天班次已結束" : "今天表定收運";
    if (mode === "extra") {
      el("serviceHours").textContent = "各站時間待確認";
    } else if (off || ended) {
      const later = Array.from({ length: 14 }, (_, i) => new Date(+date + (i + 1) * dayMs)).find(candidate => {
        const change = special(candidate);
        return change ? change === "extra" : week[candidate.getUTCDay()].first;
      });
      el("serviceHours").textContent = later ? (special(later) ? "全市加班 " : "下次收運 ") + stamp(later) : "暫無確認班次";
    } else el("serviceHours").textContent = "表定到站 " + range(run);
    const items = [run.counts[0] && "一般垃圾", run.counts[2] && "廚餘", run.counts[1] && recycling(day, true)];
    el("materials").textContent = mode === "extra" ? window.Spring2027.note("", date) :
      off || ended ? "需要今天處理？可查下方限時收受點。" : items.filter(Boolean).join("、");
    el("overnight").hidden = !carry;
    el("overnight").textContent = carry ? "前一晚仍有班次延續至凌晨 00:" + yesterdayEnd.slice(3) + "，請查各站時間。" : "";
    el("nextDay").textContent = "明天（週" + weekdays[next] + "）";
    el("nextHours").textContent = nextMode === "extra" ? window.Spring2027.note("", nextDate) :
      nextMode === "closed" ? "春節停收" : tomorrow.first ? range(tomorrow) : "例行停收";
    el("nextItems").textContent = !nextMode && tomorrow.counts[1] ? recycling(next, false) : "";
    document.querySelectorAll(".week tr[data-wd]").forEach(tr => tr.classList.toggle("now", !mode && +tr.dataset.wd === day));
    updateLinks();
    el("unavailable").hidden = true;
    el("dayPlan").hidden = false;
  }

  // The data is included in the HTML. Never combine an old page with a newer status file.
  async function verify() {
    if (verifying || document.hidden) return;
    if (!window.Spring2027) return pause();
    verifying = true;
    try {
      const res = await fetch("../data/index.status.json?check=" + Math.floor(Date.now() / 60000),
        { cache: "no-store", signal: AbortSignal.timeout(10000) });
      if (!res.ok) return pause();
      const status = await res.json();
      const checked = Date.parse(status.checked), until = Date.parse(status.expires);
      if (status.ok !== true || !(checked <= Date.now() + 300000 && until > checked &&
          until > Date.now() && until - checked <= 9 * dayMs) ||
          Object.keys(digests).some(name => status.files?.[name] !== digests[name])) return pause();
      expires = until;
      render();
    } catch { pause(); }
    finally { verifying = false; }
  }
  area.addEventListener("change", render);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { render(); verify(); } });
  addEventListener("pageshow", event => { if (event.persisted) { render(); verify(); } });
  addEventListener("online", verify);
  setInterval(render, 1000);
  setInterval(verify, 15 * 60000);
  verify();
})();

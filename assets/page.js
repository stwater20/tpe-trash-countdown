// 各區／各里靜態頁的小功能：今天有沒有收、下一班標示、清單篩選（固定台北時間）
(function () {
  const main = document.querySelector("main[data-flags]");
  if (!main) return;
  const WD = "日一二三四五六";
  const GRACE = 15;
  const toMin = t => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const now = new Date(Date.now() + 8 * 3600000);
  const w = now.getUTCDay(), nowMin = now.getUTCHours() * 60 + now.getUTCMinutes();
  const flags = main.dataset.flags, first = main.dataset.first, last = main.dataset.last;
  const kind = d => (d === 1 || d === 5) ? "平面類（紙類、衣物）" : "立體類（瓶罐、容器）";
  const previousDay = (w + 6) % 7;
  const midnight = 24 * 60;
  const lastMin = toMin(last);
  const overnightActive = flags[previousDay] === "1" && lastMin >= midnight && nowMin <= lastMin - midnight + GRACE;

  // ---- 今天有沒有收 ----
  const today = document.getElementById("today");
  if (today && /^[01]{7}$/.test(flags)) {
    let next = null;
    for (let d = 1; d <= 7; d++) { const x = (w + d) % 7; if (flags[x] === "1") { next = { d, x }; break; } }
    const nextText = !next ? "" : `下一次：${next.d === 1 ? "明天" : next.d === 2 ? "後天" : ""}（週${WD[next.x]}），回收${kind(next.x)}。`;
    let html;
    if (flags[w] === "1" && nowMin <= lastMin + GRACE) {
      html = `<b>今天（週${WD[w]}）有收運</b>：一般垃圾、廚餘、回收${kind(w)}。表定 ${first}～${last}。<span class="cheer">今天也辛苦了，倒完垃圾就好好休息吧 💚</span>`;
    } else if (flags[w] === "1") {
      html = `<b>今天的收運已結束。</b>${nextText}<span class="cheer">今天的份完成了，好好休息 🌙</span>`;
    } else {
      const status = overnightActive ? "沒有例行收運" : "停收";
      html = `<b>今天（週${WD[w]}）${status}。</b>${nextText}`;
      if (!overnightActive) html += '<span class="cheer">垃圾車休息，你也放鬆一下吧 ☕</span>';
    }
    if (overnightActive) {
      html += `<span class="cheer">昨晚（週${WD[previousDay]}）部分班次延續至今天凌晨，最晚表定 ${last.replace(/^24:/, "00:")}。收運種類按週${WD[previousDay]}班次，回收${kind(previousDay)}。</span>`;
    }
    today.innerHTML = html;
    today.hidden = false;
  }

  // ---- 「今天有垃圾車嗎」頁：明天狀態與一週表標示今天 ----
  const tomorrow = document.getElementById("tomorrow");
  if (tomorrow && /^[01]{7}$/.test(flags)) {
    const x = (w + 1) % 7;
    tomorrow.innerHTML = flags[x] === "1"
      ? `<b>明天（週${WD[x]}）有收運</b>：一般垃圾、廚餘、回收${kind(x)}。`
      : `<b>明天（週${WD[x]}）停收。</b>`;
    tomorrow.hidden = false;
  }
  const weekRow = document.querySelector(`table.week tr[data-wd="${w}"]`);
  if (weekRow) weekRow.classList.add("now");

  // ---- 里頁：標示今天的下一班 ----
  const rows = [...document.querySelectorAll("table.stops tbody tr")];
  const rowMinutes = tr => toMin(tr.querySelector("td.t").textContent);
  const overnight = flags[previousDay] === "1" && rows.find(tr => {
    const minutes = rowMinutes(tr);
    return minutes >= midnight && minutes - midnight >= nowMin - GRACE;
  });
  const next = overnight || (flags[w] === "1" && rows.find(tr => rowMinutes(tr) >= nowMin - GRACE));
  if (next) {
    next.classList.add("next");
    const cell = next.querySelector("td.t");
    cell.insertAdjacentHTML("beforeend", '<span class="badge">下一班</span>');
  }

  // ---- 篩選（路名、地標、里名；國字數字與臺/台皆可）----
  const filter = document.getElementById("filter");
  if (!filter) return;
  const CN = { "〇":0, "零":0, "一":1, "二":2, "兩":2, "三":3, "四":4, "五":5, "六":6, "七":7, "八":8, "九":9 };
  const cnNum = s => { let total = 0, cur = 0; for (const c of s) { if (c === "百") { total += (cur || 1) * 100; cur = 0; } else if (c === "十") { total += (cur || 1) * 10; cur = 0; } else cur = CN[c]; } return String(total + cur); };
  const norm = s => String(s).normalize("NFKC").toLowerCase().replace(/臺/g, "台").replace(/\s+/g, "")
    .replace(/[〇零一二兩三四五六七八九十百]+(?=[段巷弄號樓鄰])/g, cnNum);
  const items = rows.length ? rows : [...document.querySelectorAll("#villages a")];
  const keys = items.map(el => norm(el.textContent));
  const empty = document.getElementById("filterEmpty");
  filter.hidden = false;
  filter.addEventListener("input", () => {
    const terms = filter.value.split(/\s+/).map(norm).filter(Boolean);
    let shown = 0;
    items.forEach((el, i) => {
      const ok = terms.every(t => keys[i].includes(t));
      el.hidden = !ok;
      if (ok) shown++;
    });
    if (empty) empty.hidden = shown > 0;
  });
})();

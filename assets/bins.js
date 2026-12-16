// 「行人專用清潔箱」「舊衣回收箱」頁共用：依行政區／關鍵字篩選，定位找最近的據點（全部在本機計算，不上傳位置）
(function () {
  const $ = id => document.getElementById(id);
  if (!$("binTool")) return;
  const noun = $("binTool").dataset.noun || "清潔箱";
  // 有座標的列才參與「找最近的」；篩選則涵蓋所有列（官方座標錯誤的據點仍可依地址查到）
  const rows = [...document.querySelectorAll("tr[data-lon]")];
  const sections = [...document.querySelectorAll(".bin-district")];
  const binRows = [...document.querySelectorAll('tr[data-k="bin"]')];
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---- 篩選（國字數字、臺/台、全形半形皆可）----
  const CN = { "〇": 0, "零": 0, "一": 1, "二": 2, "兩": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9 };
  const cnNum = s => { let total = 0, cur = 0; for (const c of s) { if (c === "百") { total += (cur || 1) * 100; cur = 0; } else if (c === "十") { total += (cur || 1) * 10; cur = 0; } else cur = CN[c]; } return String(total + cur); };
  const norm = s => String(s).normalize("NFKC").toLowerCase().replace(/臺/g, "台").replace(/\s+/g, "")
    .replace(/[〇零一二兩三四五六七八九十百]+(?=[段巷弄號樓鄰])/g, cnNum);
  const keys = binRows.map(r => norm(r.textContent));
  function applyFilter() {
    const d = $("binDistrict").value;
    const terms = $("binFilter").value.split(/\s+/).map(norm).filter(Boolean);
    let shown = 0;
    binRows.forEach((r, i) => {
      const ok = (!d || r.dataset.d === d) && terms.every(t => keys[i].includes(t));
      r.hidden = !ok;
      if (ok) shown++;
    });
    sections.forEach(s => { s.hidden = !s.querySelector("tbody tr:not([hidden])"); });
    $("binEmpty").hidden = shown > 0;
  }
  $("binDistrict").addEventListener("change", applyFilter);
  $("binFilter").addEventListener("input", applyFilter);

  // ---- 定位找最近的清潔箱 ----
  const fmt = d => d < 1000 ? `${Math.round(d)} 公尺` : `${(d / 1000).toFixed(1)} 公里`;
  const status = text => { $("binStatus").textContent = text; };
  const btn = $("binGeo"), label = btn.innerHTML;
  btn.addEventListener("click", () => {
    const policy = document.permissionsPolicy || document.featurePolicy;
    if (policy?.allowsFeature && !policy.allowsFeature("geolocation")) {
      status("此頁的安全設定暫未開放定位。請改用下方的行政區或路名查詢。");
      return;
    }
    if (!navigator.geolocation) { status("此瀏覽器不支援定位，請改用下方的行政區清單。"); return; }
    btn.disabled = true; btn.textContent = "正在取得位置…";
    navigator.geolocation.getCurrentPosition(pos => {
      btn.disabled = false; btn.innerHTML = label;
      const { latitude: la, longitude: lo } = pos.coords;
      const dist = r => Math.hypot((+r.dataset.lon - lo) * 111320 * Math.cos(la * Math.PI / 180), (+r.dataset.lat - la) * 110600);
      const near = rows.map(r => [dist(r), r]).sort((a, b) => a[0] - b[0]).slice(0, 10);
      if (!near.length || near[0][0] > 5000) {
        status(`最近的${noun}在 ${near.length ? fmt(near[0][0]) : "很遠的地方"}，你可能不在台北市。`);
        $("binNearest").hidden = true;
        return;
      }
      status(`離你最近的 ${near.length} 個${noun}（直線距離）：`);
      $("binNearest").innerHTML = near.map(([d, r]) => {
        const cells = r.querySelectorAll("td");
        const venue = r.dataset.k === "venue";
        const nav = r.querySelector("a").getAttribute("href");
        const sub = r.dataset.sub ? `・${esc(r.dataset.sub)}` : venue ? `・場域自設 ${esc(cells[1].textContent)}` : "";
        return `<li><span><b>${esc(r.dataset.name || cells[0].textContent)}</b><small>${esc(r.dataset.d)}${sub}</small></span>
          <span class="bin-d">${fmt(d)}<a href="${esc(nav)}" target="_blank" rel="noopener">導航</a></span></li>`;
      }).join("");
      $("binNearest").hidden = false;
      $("binNearest").scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, err => {
      btn.disabled = false; btn.innerHTML = label;
      status(err.code === 1 ? "尚未取得定位權限，請在瀏覽器設定中允許，或改用下方的行政區清單。" : "暫時無法定位，請稍後再試，或改用下方的行政區清單。");
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  });
})();

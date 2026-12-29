// Loaded only when the visitor chooses the map view. Coordinates and ranking stay local.
(() => {
  const labels = {
    zh: {
      map: "台北市清運點地圖", zoomIn: "放大", zoomOut: "縮小", fit: "顯示全部",
      near: "搜尋這一帶", group: "個清運點", choose: "選擇清運點", close: "關閉",
      selected: "已選", next: "下一班",
      schedule: "表定清運點，未提供車輛即時位置。",
      title: "台北倒垃圾", locate: "定位找附近", all: "全部", spans: ["15 分內", "30 分內", "1 小時內"],
      filter: "表定開始時間", clock: "看時刻", minutes: "看倒數", unit: "分後", stops: "站",
      scheduled: "表定", now: "停靠中", check: "待確認", details: "完整班表", vehicle: "同車下一站",
      route: "同線下一站", nearby: "附近稍晚班次", straight: "直線約", center: "距選點", you: "你", picked: "選點",
      help: "點站數放大，或從清單選站", count: n => "地圖內 " + n + " 站",
      nearest: "距離最近", earliest: "時間最早", sort: "清運點排序", more: "顯示更多站點",
      expand: "展開清單", list: "回到清單", fromMap: "距中心", fromYou: "距你",
      none: "這段時間沒有班次", outside: "這裡沒有符合的站點",
      paused: "班表尚未確認，倒數已暫停。", reset: "查看全部站點", back: "回到地圖",
      privacy: "OpenStreetMap 會收到地圖瀏覽範圍。",
      failed: "街道底圖暫時無法載入，可切換到清單查看班次。", retry: "重新載入底圖",
      empty: "這些清運點沒有可顯示的座標，請改用清單。",
    },
    en: {
      map: "Taipei collection stops", zoomIn: "Zoom in", zoomOut: "Zoom out", fit: "Show all",
      near: "Search this area", group: "stops", choose: "Choose a stop", close: "Close",
      selected: "Selected", next: "Next pickup",
      schedule: "Scheduled stops only. Live truck locations are unavailable.",
      title: "Taipei", locate: "Locate me", all: "All", spans: ["15 min", "30 min", "1 hr"], filter: "Scheduled times",
      clock: "Times", minutes: "Minutes", unit: "m", stops: "stops", scheduled: "Schedule", now: "Now", check: "Check",
      details: "Timetable", vehicle: "Next stop", route: "Next on route", nearby: "Later nearby", straight: "Direct", center: "From pin",
      you: "You", picked: "Pin", help: "Tap a count to zoom or pick a stop below.", count: n => n === "1" ? "1 stop in view" : n + " stops in view",
      nearest: "Nearest", earliest: "Earliest", sort: "Sort stops", more: "Show more stops",
      expand: "Full list", list: "Back to list", fromMap: "From center", fromYou: "From you",
      none: "No pickups in this time range", outside: "No matching stops in view",
      paused: "Unverified schedule. Countdown paused.", reset: "Show all stops", back: "Back to map",
      privacy: "OpenStreetMap receives the visible map area.",
      failed: "Street map unavailable. Switch to the list to see pickup times.", retry: "Retry map",
      empty: "No coordinates available for these stops. Switch to the list.",
    },
    vi: {
      map: "Bản đồ điểm thu gom Đài Bắc", zoomIn: "Phóng to", zoomOut: "Thu nhỏ", fit: "Xem tất cả",
      near: "Tìm quanh đây", group: "điểm thu gom", choose: "Chọn điểm thu gom", close: "Đóng",
      selected: "Đã chọn", next: "Lượt tiếp theo",
      schedule: "Chỉ hiển thị điểm thu gom theo lịch, không có vị trí xe theo thời gian thực.",
      title: "Đài Bắc", locate: "Định vị", all: "Tất cả", spans: ["15 phút", "30 phút", "1 giờ"], filter: "Giờ thu gom",
      clock: "Giờ", minutes: "Đếm ngược", unit: "ph", stops: "điểm", scheduled: "Lịch", now: "Đang dừng", check: "Chờ",
      details: "Xem lịch", vehicle: "Điểm kế tiếp", route: "Cùng tuyến", nearby: "Muộn hơn", straight: "Đường thẳng", center: "Từ ghim",
      you: "Bạn", picked: "Ghim", help: "Chạm vào số để phóng to hoặc chọn điểm bên dưới.", count: n => n + " điểm trên bản đồ",
      nearest: "Gần nhất", earliest: "Sớm nhất", sort: "Sắp xếp", more: "Xem thêm điểm",
      expand: "Mở rộng", list: "Danh sách", fromMap: "Từ tâm", fromYou: "Cách bạn",
      none: "Không có xe trong thời gian này", outside: "Không có điểm nào trong khung nhìn",
      paused: "Chưa xác minh lịch. Tạm dừng đếm ngược.", reset: "Xem tất cả", back: "Về bản đồ",
      privacy: "OpenStreetMap nhận thông tin khu vực đang xem.",
      failed: "Không tải được bản đồ đường phố. Hãy xem lịch trong danh sách.", retry: "Tải lại bản đồ",
      empty: "Những điểm này chưa có tọa độ. Vui lòng xem danh sách.",
    },
    id: {
      map: "Peta titik pengangkutan Taipei", zoomIn: "Perbesar", zoomOut: "Perkecil", fit: "Lihat semua",
      near: "Cari di area ini", group: "titik pengangkutan", choose: "Pilih titik", close: "Tutup",
      selected: "Dipilih", next: "Jadwal berikutnya",
      schedule: "Hanya titik terjadwal. Lokasi truk secara langsung tidak tersedia.",
      title: "Taipei", locate: "Lokasi saya", all: "Semua", spans: ["15 mnt", "30 mnt", "1 jam"], filter: "Jadwal pengangkutan",
      clock: "Waktu", minutes: "Hitung", unit: "mnt", stops: "titik", scheduled: "Jadwal", now: "Berhenti", check: "Cek",
      details: "Jadwal", vehicle: "Titik berikutnya", route: "Satu rute", nearby: "Lebih sore", straight: "Garis lurus", center: "Dari pin",
      you: "Anda", picked: "Pin", help: "Ketuk angka untuk memperbesar atau pilih titik di bawah.", count: n => n + " titik di peta",
      nearest: "Terdekat", earliest: "Paling awal", sort: "Urutkan titik", more: "Tampilkan lainnya",
      expand: "Daftar", list: "Ke daftar", fromMap: "Dari tengah", fromYou: "Jarak Anda",
      none: "Tidak ada jadwal dalam rentang ini", outside: "Tidak ada titik di tampilan ini",
      paused: "Jadwal belum diverifikasi. Hitung mundur dijeda.", reset: "Lihat semua", back: "Kembali ke peta",
      privacy: "OpenStreetMap menerima area peta yang dilihat.",
      failed: "Peta jalan tidak tersedia. Buka daftar untuk melihat jadwal.", retry: "Muat ulang peta",
      empty: "Koordinat tidak tersedia. Silakan buka daftar.",
    },
  };
  let active;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    if (tag === "button") node.type = "button";
    return node;
  }

  const setText = (node, value) => { if (node.textContent !== value) node.textContent = value; };
  const briefName = name => name.replace(/^臺北市[^區]+區/, "").replace(/([街路]) *(\d+) +巷/g, "$1$2巷");
  const shortDay = run => run.day?.split("（")[0] || "";
  function tool(name, label, path, text) {
    const b = element("button", name);
    b.title = label;
    b.setAttribute("aria-label", label);
    // Icons are constants. All names and values from schedules use textContent.
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
    if (text) b.append(element("span", "", label));
    return b;
  }

  function hide() {
    if (!active) return;
    active.observer?.disconnect();
    active.map?.remove();
    active.dialog?.close();
    active.container.replaceChildren();
    active = null;
  }

  function show({ container, rows, center, located, onSelect, onNearby, onClose, onLocate, geoNote, lang,
    selectedStop, now, getRun, getLater, distance, valid, regionName }) {
    const prev = active?.container === container ? active : null;
    const settings = { span: prev?.settings.span || 0, clock: !!prev?.settings.clock, byTime: !!prev?.settings.byTime };
    hide();
    const copy = regionName ? { ...labels.zh, map: regionName + "清運點地圖",
      schedule: regionName === "新北市" ? "地圖顯示表定清運點。選站後可在「完整班表」查車。" : labels.zh.schedule,
      title: regionName.slice(0, -1) + "倒垃圾" } : labels[lang] || labels.zh;
    const hasCoords = s => Number.isFinite(s[3]) && Number.isFinite(s[4]) && s[3] > 0 && s[4] > 0;
    const names = new Set(), repeated = new Set(), byGroup = new Map(), points = [];
    function addPoint(row) {
      if (byGroup.has(row.group)) return byGroup.get(row.group);
      const stop = row.group.includes(selectedStop) && hasCoords(selectedStop) ? selectedStop : row.group.find(hasCoords);
      if (!stop) return;
      if (names.has(stop[0])) repeated.add(stop[0]);
      names.add(stop[0]);
      const point = { row, coords: [stop[4], stop[3]], stop };
      points.push(point);
      byGroup.set(row.group, point);
      return point;
    }
    rows.forEach(addPoint);
    const nameOf = ({ stop }) => repeated.has(stop[0]) ? stop[0] + " · " + stop[1] : stop[0];
    if (!points.length || !window.L) {
      container.replaceChildren(element("p", "map-notice", points.length ? copy.failed : copy.empty));
      active = { container, settings };
      return;
    }

    const dialog = element("dialog", "stop-map-dialog");
    dialog.setAttribute("aria-label", copy.map);
    const tools = element("div", "stop-map-actions");
    tools.append(element("h2", "map-title", copy.title));
    const filters = element("div", "map-filters");
    tools.append(filters);
    const fit = tool("map-fit", copy.fit, '<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>');
    if (onNearby) {
      const near = tool("map-near", copy.near, '<circle cx="10" cy="10" r="6.5"/><path d="m15 15 5.5 5.5"/>', true);
      near.onclick = () => { const { lat, lng } = map.getCenter(); onNearby([lat, lng]); };
      tools.append(near);
    }
    if (onLocate) {
      const locate = tool("map-locate", copy.locate, '<circle cx="12" cy="12" r="7"/><path d="M12 2v4m10 6h-4M12 22v-4M2 12h4"/><circle cx="12" cy="12" r="2"/>');
      locate.onclick = onLocate;
      tools.append(locate);
    }
    const close = tool("map-collapse", copy.close + " · " + copy.map, '<path d="M6 6l12 12M18 6 6 18"/>');
    close.onclick = onClose || hide;
    tools.append(fit, close);

    const ranges = element("div", "map-ranges");
    ranges.setAttribute("role", "group");
    ranges.setAttribute("aria-label", copy.filter);
    const buttons = [0, 15, 30, 60].map((span, i) => {
      const b = element("button", "", i ? copy.spans[i - 1] : copy.all);
      b.onclick = () => { settings.span = span; refresh(true); };
      ranges.append(b);
      return [b, span];
    });
    const toggle = tool("map-display", copy.clock, '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>', true);
    toggle.onclick = () => { settings.clock = !settings.clock; refresh(); };
    filters.append(ranges, toggle);

    const frame = element("div", "stop-map-frame");
    const stage = element("div", "stop-map-stage");
    stage.tabIndex = 0;
    stage.autofocus = true;
    stage.setAttribute("role", "region");
    stage.setAttribute("aria-label", copy.map);
    stage.setAttribute("aria-describedby", "stop-map-instructions");
    const choices = element("div", "stop-map-choices");
    const notice = element("div", "map-notice");
    notice.setAttribute("role", "status");
    const retry = element("button", "map-retry", copy.retry);
    notice.append(element("span", "", copy.failed), retry);
    const message = element("div", "map-message", geoNote);
    message.setAttribute("role", "status");
    message.onclick = () => { message.hidden = true; };
    message.hidden = !geoNote;
    choices.hidden = notice.hidden = true;
    frame.append(stage, message, notice, choices);

    const sheet = element("div", "map-sheet");
    const info = element("div", "map-info");
    info.setAttribute("aria-live", "polite");
    info.setAttribute("aria-atomic", "true");
    const summary = element("button", "stop-map-summary");
    const address = element("strong", "map-address");
    const lead = element("span", "map-lead");
    const dist = element("span", "map-dist");
    const time = element("span", "map-time");
    const route = element("span", "map-route");
    summary.append(address, lead, dist, time, route);
    const art = document.querySelector(".hero-art svg.truck-art")?.cloneNode(true);
    const guide = element("div", "map-guide");
    const headline = element("strong", "map-headline");
    const tip = element("p", "map-tip", copy.help);
    guide.append(headline, tip);
    const listIcon = '<path d="M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5"/>';
    const backToList = tool("map-list-back", copy.list, listIcon, true);
    const preview = element("div", "map-preview");
    preview.append(backToList, summary);
    info.append(preview, guide);
    if (art) info.append(art);
    const actions = element("div", "map-sheet-actions");
    const details = element("button", "map-details", copy.details);
    const later = element("button", "map-later");
    later.append(element("span", ""), element("b", ""), element("small", ""));
    const jump = element("button", "map-jump");
    jump.append(element("span", ""), element("b", ""), element("small", ""));
    const reset = element("button", "map-reset", copy.reset);
    reset.onclick = () => {
      if (settings.span) { settings.span = 0; refresh(true); }
      if (!visible.size) fitResults();
      stage.focus({ preventScroll: true });
    };
    actions.append(later, details, jump, reset);

    const browse = element("div", "map-browse");
    const sort = element("div", "map-sort");
    sort.setAttribute("role", "group");
    sort.setAttribute("aria-label", copy.sort);
    const nearest = tool("map-nearest", copy.nearest, '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/>', true);
    const earliest = tool("map-earliest", copy.earliest, '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>', true);
    nearest.onclick = () => { settings.byTime = false; renderList(true); };
    earliest.onclick = () => { settings.byTime = true; renderList(true); };
    const expand = tool("map-expand", copy.expand, listIcon, true);
    expand.setAttribute("aria-controls", "map-results");
    expand.onclick = () => setExpanded(!dialog.classList.contains("list-open"));
    sort.append(nearest, earliest, expand);
    const results = element("div", "map-results");
    results.id = "map-results";
    const more = element("button", "map-more", copy.more);
    browse.append(sort, results);
    const help = element("p", "stop-map-help");
    help.id = "stop-map-instructions";
    help.append(element("strong", "", copy.schedule), " ", element("span", "stop-map-privacy", copy.privacy));
    sheet.append(info, actions, browse, help);
    dialog.append(tools, frame, sheet);
    container.replaceChildren(dialog);
    dialog.showModal();

    const map = L.map(stage, {
      zoomControl: false, scrollWheelZoom: true, minZoom: regionName ? 7 : 10, maxZoom: 19,
      maxBounds: regionName ? [[21, 118], [27, 123]] : [[24.88, 121.36], [25.26, 121.75]], maxBoundsViscosity: 1,
      zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false
    });
    active = { map, rows, container, dialog, settings };
    active.message = text => { message.textContent = text; message.hidden = false; };
    active.suspend = () => {
      if (!dialog.open) return false;
      dialog.close();
      return true;
    };
    active.resume = () => {
      if (dialog.open) return false;
      dialog.showModal();
      map.invalidateSize({ animate: false });
      (stage.querySelector(".map-picked") || stage).focus({ preventScroll: true });
      return true;
    };
    function setExpanded(expanded) {
      dialog.classList.toggle("list-open", expanded);
      expand.setAttribute("aria-expanded", String(expanded));
      expand.title = expanded ? copy.back : copy.expand;
      expand.setAttribute("aria-label", expand.title);
      setText(expand.lastChild, expand.title);
    }
    setExpanded(false);
    dialog.oncancel = e => {
      e.preventDefault();
      if (!choices.hidden) choices.querySelector(".map-close").click();
      else if (dialog.classList.contains("list-open")) { setExpanded(false); expand.focus(); }
      else close.click();
    };
    dialog.onclick = e => {
      if (e.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientY < r.top || e.clientX > r.right || e.clientY > r.bottom) close.click();
    };
    const hasCenter = Array.isArray(center) && center.length === 2 && center.every(Number.isFinite)
      && map.options.maxBounds.contains(center);
    const fitArea = bounds => map.fitBounds(bounds, { padding: [44, 52], maxZoom: 18, animate: false });
    const fitResults = () => {
      setExpanded(false);
      fitArea(L.latLngBounds((filtered.length ? filtered : points).map(p => p.coords)));
    };
    const findPoint = stop => stop && points.find(p => p.row.group.includes(stop));
    const initial = findPoint(selectedStop);
    let selected = initial || (points.length === 1 ? points[0] : null);
    let filtered = points;
    let suggestion = null, current = now();
    let preferred = initial ? getRun(initial.row, current, selectedStop) : null;
    const runs = new Map();
    function runOf(point) {
      if (!runs.has(point)) {
        let run = getRun(point.row, current, point === selected ? preferred?.stop : null);
        if (point === selected && preferred && +run.at !== +preferred.at) {
          preferred = null;
          run = getRun(point.row, current);
        }
        runs.set(point, run);
      }
      return runs.get(point);
    }
    const allowed = point => !settings.span || (runOf(point).minutes != null && runOf(point).minutes <= settings.span);
    if (selected) map.setView(selected.coords, 18);
    else if (hasCenter) {
      // Frame a walkable block in dense districts, but include the closest
      // stops in areas with sparse coverage. Rows are ordered by distance.
      const nearby = points.slice(0, 8);
      fitArea(L.latLngBounds(nearby.map(p => p.coords)).extend(center));
    } else fitResults();
    fit.onclick = fitResults;
    L.control.zoom({ position: "bottomleft", zoomInTitle: copy.zoomIn, zoomOutTitle: copy.zoomOut }).addTo(map);
    retry.onclick = TrashStreets.add(map, failed => { notice.hidden = !failed; });
    if (onNearby) {
      const target = element("div", "map-target");
      target.setAttribute("aria-hidden", "true");
      frame.append(target);
      map.on("movestart", () => { target.classList.add("moving"); message.hidden = true; });
      map.on("moveend", () => target.classList.remove("moving"));
    }
    if (hasCenter) {
      const user = element("div", located ? "map-user" : "map-center");
      user.append(element("span", "", located ? copy.you : copy.picked));
      L.marker(center, {
        icon: L.divIcon({ html: user, className: "map-origin", iconSize: [36, 44], iconAnchor: [18, 38] }),
        interactive: false, keyboard: false, zIndexOffset: -500
      }).addTo(map);
    }
    const markers = L.layerGroup().addTo(map);
    const visible = new Map(), choiceTimes = new Map();
    function hideChoices() {
      choices.hidden = true;
      choices.replaceChildren();
      choiceTimes.clear();
    }
    const batch = 20;
    let limit = batch, overview = null;
    const entries = new Map();
    function choose(point, run, fromList = false) {
      if (!selected || (fromList && !overview)) {
        overview = { center: map.getCenter(), zoom: map.getZoom(), expanded: dialog.classList.contains("list-open"),
          top: results.scrollTop, limit, point: fromList ? point : null };
      }
      setExpanded(false);
      hideChoices();
      selected = point;
      preferred = run || null;
      refresh(!!run);
      if (fromList) {
        const zoom = map.getZoom() >= 18 && point.marker?.matches(".map-cluster") ? 19 : 18;
        map.setView(point.coords, Math.max(zoom, map.getZoom()), { animate: false });
        details.focus({ preventScroll: true });
      } else if (run) {
        const pos = map.latLngToContainerPoint(point.coords), size = map.getSize();
        if (map.getZoom() < 17 || pos.x < 44 || pos.y < 65 || pos.x > size.x - 44 || pos.y > size.y - 35)
          map.setView(point.coords, Math.max(map.getZoom(), 17), { animate: false });
      }
    }
    backToList.onclick = () => {
      const previous = overview;
      overview = selected = preferred = null;
      if (previous) map.setView(previous.center, previous.zoom, { animate: false });
      limit = previous?.limit || batch;
      refresh();
      setExpanded(!!previous?.expanded && !!visible.size && expand.offsetWidth > 0);
      results.scrollTop = previous?.top || 0;
      (entries.get(previous?.point) || (browse.hidden ? stage : nearest)).focus({ preventScroll: true });
    };
    summary.onclick = details.onclick = () => {
      if (!selected) return;
      const run = runOf(selected);
      onSelect(selected.row, run.stop);
    };
    later.onclick = () => {
      if (!suggestion) return;
      const { row, run } = suggestion;
      const fresh = getRun(row, now(), run.stop);
      if (!fresh.at || +fresh.at !== +run.at) { refresh(true); return; }
      const point = addPoint(row);
      if (settings.span && fresh.minutes > settings.span) settings.span = [30, 60].find(n => n >= fresh.minutes) || 0;
      choose(point, fresh);
      if (later.hidden) details.focus({ preventScroll: true });
    };
    // Only the visible stops are ranked. Bind rows to points so a clock tick
    // won't discard focus or the user's place in a long, scrolled list.
    function entryFor(point) {
      const button = element("button", "map-entry");
      const when = element("span", "map-when");
      when.append(element("b", ""), element("small", ""));
      const where = element("span", "map-where");
      where.append(element("strong", ""), element("small", ""));
      button.append(when, where);
      button.onclick = () => choose(point, null, true);
      button.onmouseenter = button.onfocus = () => point.marker?.classList.add("map-highlight");
      button.onmouseleave = button.onblur = () => point.marker?.classList.remove("map-highlight");
      return button;
    }
    function renderList(resetList = false) {
      nearest.setAttribute("aria-pressed", String(!settings.byTime));
      earliest.setAttribute("aria-pressed", String(settings.byTime));
      earliest.disabled = !valid();
      if (resetList) {
        limit = batch;
        results.scrollTop = 0;
      }
      const middle = map.getCenter();
      const origin = hasCenter ? center : [middle.lat, middle.lng];
      const prefix = hasCenter ? (located ? copy.fromYou : copy.center) : copy.fromMap;
      const ranked = [];
      for (const { group } of visible.values()) {
        for (const point of group) {
          const meters = hasCenter && point.row.d != null ? point.row.d : map.distance(origin, point.coords);
          const at = settings.byTime ? runOf(point).at?.getTime() ?? Infinity : 0;
          ranked.push({ point, meters, at });
        }
      }
      ranked.sort((a, b) => a.at - b.at || a.meters - b.meters);
      const page = ranked.slice(0, limit);
      const shown = new Set(page.map(({ point }) => point));
      for (const [point, button] of entries) {
        if (shown.has(point)) continue;
        button.remove();
        entries.delete(point);
      }
      for (const [i, { point }] of page.entries()) {
        const run = runOf(point);
        const button = entries.get(point) || entryFor(point);
        entries.set(point, button);
        const when = button.firstChild, where = button.lastChild;
        const soon = !settings.clock && run.minutes > 0 && run.minutes <= 60;
        setText(when.firstChild, run.at ? run.clock : copy.check);
        setText(when.lastChild, run.active ? copy.now : soon ? run.minutes + " " + copy.unit : shortDay(run));
        when.classList.toggle("soon", !!run.active || (run.minutes > 0 && run.minutes <= 15));
        when.classList.toggle("future", !run.today || !run.at);
        setText(where.firstChild, briefName(nameOf(point)));
        const distLabel = distance ? prefix + " " + distance(point.stop, origin) : "";
        setText(where.lastChild, [point.row.data?.city, distLabel].filter(Boolean).join(" · "));
        button.title = [nameOf(point), run.label, where.lastChild.textContent].filter(Boolean).join(" · ");
        button.setAttribute("aria-label", button.title);
        if (point === selected) button.setAttribute("aria-current", "location");
        else button.removeAttribute("aria-current");
        if (results.children[i] !== button) results.insertBefore(button, results.children[i] || null);
      }
      if (ranked.length <= limit) more.remove();
      else if (!more.isConnected) results.append(more);
      return ranked.length;
    }
    more.onclick = () => {
      const index = limit;
      limit += batch;
      renderList();
      results.children[index]?.focus({ preventScroll: true });
    };
    // A time filter can leave the current block empty. Offer the nearest
    // matching stop to the viewport without changing the filter or panning.
    function offerClosest() {
      const middle = map.getCenter();
      let closest, best = Infinity;
      for (const point of filtered) {
        const meters = middle.distanceTo(point.coords);
        if (meters < best) { closest = point; best = meters; }
      }
      if (!closest) return;
      const run = runOf(closest);
      const from = distance ? copy.fromMap + " " + distance(closest.stop, [middle.lat, middle.lng]) : copy.nearest;
      setText(jump.firstChild, from);
      setText(jump.children[1], run.at ? run.clock : copy.check);
      setText(jump.lastChild, briefName(nameOf(closest)));
      jump.title = [from, nameOf(closest), run.label].join(" · ");
      jump.setAttribute("aria-label", jump.title);
      jump.onclick = () => choose(closest, null, true);
      jump.hidden = false;
    }
    function renderSheet(resetList = false) {
      const empty = !filtered.length || !visible.size;
      const picked = !!selected;
      sheet.classList.toggle("has-preview", picked);
      sheet.classList.toggle("no-stops", !picked && empty);
      preview.hidden = details.hidden = !picked;
      guide.hidden = picked;
      browse.hidden = empty;
      if (empty) setExpanded(false);
      const count = renderList(resetList);
      reset.hidden = picked || !empty;
      jump.hidden = true;
      suggestion = null;
      if (picked) {
        const run = runOf(selected);
        const full = nameOf(selected);
        setText(address, briefName(full));
        address.title = full;
        setText(lead, run.countdown || copy.check);
        setText(time, (run.at ? copy.scheduled + " " : "") + (run.today ? run.range : run.label));
        setText(route, [selected.row.data?.city, run.stop[8]].filter(Boolean).join(" · "));
        setText(dist, hasCenter ? (located ? copy.straight : copy.center) + " " + distance(selected.stop, center) : "");
        summary.setAttribute("aria-label", [copy.selected, nameOf(selected), copy.next, run.label, copy.details].join(" · "));
        suggestion = getLater?.(selected.row, run, current);
      } else {
        setText(headline, !filtered.length ? copy.none : empty ? copy.outside : copy.count(count.toLocaleString()));
        if (empty && filtered.length && valid()) offerClosest();
        tip.hidden = empty;
        setText(reset, settings.span ? copy.reset : copy.fit);
      }
      later.hidden = !suggestion;
      if (suggestion) {
        const { kind, run } = suggestion;
        setText(later.firstChild, copy[kind]);
        setText(later.children[1], run.clock);
        setText(later.lastChild, briefName(run.stop[0]));
        later.title = copy[kind] + " · " + run.stop[0] + " · " + run.label;
        later.setAttribute("aria-label", later.title);
      }
      actions.hidden = later.hidden && details.hidden && reset.hidden;
    }
    function labelPins() {
      for (const [b, { group, chooseGroup }] of visible) {
        const picked = !!selected && group.includes(selected);
        b.classList.toggle("map-picked", picked);
        if (picked) b.setAttribute("aria-current", "location");
        else b.removeAttribute("aria-current");
        let label;
        if (group.length === 1) {
          const point = group[0], run = runOf(point);
          const minutes = !settings.clock && run.minutes > 0 && run.minutes <= 60;
          const value = !run.at ? copy.check : run.active ? copy.now :
            minutes ? run.minutes + " " + copy.unit : run.clock;
          setText(b.firstChild, value);
          b.classList.toggle("map-future", !run.today || !run.at);
          b.classList.toggle("map-active", !!run.active);
          b.lastChild.hidden = !run.at || run.today || minutes;
          setText(b.lastChild, !b.lastChild.hidden ? shortDay(run) : "");
          label = nameOf(point) + " · " + run.label;
        } else {
          label = group.length + " " + copy.group + " · " + (chooseGroup ? copy.choose : copy.zoomIn);
          if (picked) label += " · " + nameOf(selected);
        }
        b.setAttribute("aria-label", label);
        b.title = label;
      }
      for (const [time, point] of choiceTimes) setText(time, runOf(point).label);
    }
    function refresh(rebuild = false) {
      current = now();
      runs.clear();
      if (!valid()) {
        settings.span = 0;
        settings.byTime = false;
        active.message(copy.paused);
      }
      for (const [button, span] of buttons) {
        button.setAttribute("aria-pressed", String(settings.span === span));
        button.disabled = !!span && !valid();
      }
      toggle.disabled = !valid();
      toggle.title = settings.clock ? copy.minutes : copy.clock;
      toggle.setAttribute("aria-label", toggle.title);
      setText(toggle.lastChild, toggle.title);
      const next = settings.span ? points.filter(allowed) : points;
      const changed = next.length !== filtered.length || next.some((p, i) => filtered[i] !== p);
      filtered = next;
      if (selected && !allowed(selected)) { overview = preferred = selected = null; }
      if (rebuild || changed) draw();
      else { labelPins(); renderSheet(); }
    }

    // At maximum zoom or the same coordinates, offer every constituent stop.
    function showChoices(group, trigger) {
      const back = element("button", "map-close", copy.back);
      back.onclick = () => { hideChoices(); trigger.focus({ preventScroll: true }); };
      choiceTimes.clear();
      choices.replaceChildren(back, element("strong", "", copy.choose));
      for (const point of group) {
        const button = element("button", "map-choice", nameOf(point));
        const time = element("b", "map-time", runOf(point).label);
        choiceTimes.set(time, point);
        button.append(time);
        if (point === selected) button.setAttribute("aria-current", "location");
        button.onclick = () => { trigger.focus({ preventScroll: true }); choose(point); };
        choices.append(button);
      }
      choices.hidden = false;
      (choices.querySelector("[aria-current]") || choices.querySelector(".map-choice")).focus();
    }
    function draw() {
      const hadFocus = stage.querySelector(".map-marker:focus-within") || choices.contains(document.activeElement);
      for (const { group } of visible.values()) for (const point of group) point.marker = null;
      markers.clearLayers();
      visible.clear();
      hideChoices();
      // Keep labels tappable at the edges, clear of the zoom control and
      // attribution. Bin the adjusted labels, never change the stop coordinates.
      const { min, max } = map.getPixelBounds();
      const creditWidth = map.attributionControl.getContainer().offsetWidth;
      const place = pos => {
        const x = Math.max(min.x + 37, Math.min(pos.x, max.x - 37));
        const margin = x < min.x + 82 ? 83 : x > max.x - creditWidth - 36 ? 28 : 10;
        return L.point(x, Math.max(min.y + 48, Math.min(pos.y, max.y - margin)));
      };
      for (const { group, position } of TrashStreets.groups(map, filtered, 74, 55, place)) {
        const multiple = group.length > 1;
        const chooseGroup = multiple && (map.getZoom() === map.getMaxZoom() || group.every(p =>
          p.coords[0] === group[0].coords[0] && p.coords[1] === group[0].coords[1]));
        const b = element("button", multiple ? "map-cluster" : "map-pin");
        for (const point of group) point.marker = b;
        if (multiple) b.append(element("b", "", String(group.length)), element("small", "", copy.stops));
        else {
          b.append(element("b", ""), element("small", ""));
          const offset = map.project(group[0].coords).subtract(position);
          if (offset.x || offset.y) {
            b.classList.add("map-offset");
            b.style.setProperty("--post", Math.hypot(offset.x, offset.y + 9) + "px");
            b.style.setProperty("--angle", Math.atan2(-offset.x, offset.y + 9) + "rad");
          }
        }
        visible.set(b, { group, chooseGroup });
        b.onclick = event => {
          event.stopPropagation();
          if (!multiple) return choose(group[0]);
          if (chooseGroup) return showChoices(group, b);
          const area = L.latLngBounds(group.map(p => p.coords));
          const zoom = Math.max(map.getZoom() + 1, map.getBoundsZoom(area, false, [92, 110]));
          map.setView(area.getCenter(), Math.min(map.getZoom() + 3, zoom), { animate: false });
          stage.focus({ preventScroll: true });
        };
        L.marker(map.unproject(position), {
          icon: L.divIcon({ html: b, className: "map-marker", iconSize: [70, 52], iconAnchor: [35, 44] }),
          keyboard: false, riseOnHover: true
        }).addTo(markers);
      }
      labelPins();
      renderSheet(true);
      if (hadFocus) stage.focus({ preventScroll: true });
    }
    map.on("moveend", () => {
      if (selected && !map.getBounds().contains(selected.coords)) overview = preferred = selected = null;
      draw();
    });
    active.select = stop => {
      const match = findPoint(stop);
      if (selected === match && (!stop || runOf(match).stop === stop)) return;
      if (match) {
        selected = match;
        preferred = getRun(match.row, now(), stop);
        runs.clear();
        if (!allowed(match)) settings.span = 0;
        if (!map.getBounds().contains(match.coords)) map.setView(match.coords, 17, { animate: false });
      } else overview = selected = preferred = null;
      refresh();
    };
    active.refresh = refresh;
    refresh(true);
    stage.focus({ preventScroll: true });
    if (window.ResizeObserver) {
      active.observer = new ResizeObserver(() => {
        if (dialog.open && stage.clientHeight) {
          if (dialog.classList.contains("list-open") && !expand.offsetWidth) setExpanded(false);
          map.invalidateSize({ animate: false });
        }
      });
      active.observer.observe(stage);
    }
  }

  window.TrashMap = {
    show, hide, select: stop => active?.select?.(stop), refresh: () => active?.refresh?.(),
    resume: () => active?.resume?.(), suspend: () => active?.suspend?.(), suspended: () => active?.dialog?.open === false,
    message: text => active?.message?.(text)
  };
})();

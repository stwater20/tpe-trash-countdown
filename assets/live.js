// 車輛動態僅在使用者開啟、按更新或勾選自動更新時讀取，與表定班次、離線資料分開。
(() => {
  const opener = document.getElementById("liveBtn");
  if (!opener) return;
  const cities = {
    "new-taipei": {
      name: "新北市", minutes: 5, pollMinutes: 3,
      api: "/api/ntpc-gps",
      source: "https://data.gov.tw/dataset/122972",
      official: "https://crd-rubbish.epd.ntpc.gov.tw/dispPageBox/Ntpcepd/NtpMP.aspx?ddsPageID=MAP",
      label: "新北市官方動態地圖"
    },
    taichung: {
      name: "台中市", minutes: 15,
      api: "https://newdatacenter.taichung.gov.tw/api/v1/no-auth/resource.download?rid=c923ad20-2ec6-43b9-b3ab-54527e99f7bc",
      source: "https://data.gov.tw/dataset/83558",
      official: "https://cleaner.epb.taichung.gov.tw/", label: "台中垃圾清運大車隊"
    },
    tainan: {
      name: "台南市", minutes: 10,
      api: "https://soa.tainan.gov.tw/Api/Service/Get/2c8a70d5-06f2-4353-9e92-c40d33bcd969",
      source: "https://data.gov.tw/dataset/136310",
      official: "https://play.google.com/store/apps/details?id=tw.gov.tainan.GarbageTruck", label: "臺南環保通 App"
    },
    kaohsiung: {
      name: "高雄市", minutes: 5,
      api: "https://openapi.kcg.gov.tw/Api/Service/Get/aaf4ce4b-4ca8-43de-bfaf-6dc97e89cac0",
      source: "https://data.gov.tw/dataset/138256",
      official: "https://ksepb.kcg.gov.tw/WasteCollectionStatus", label: "高雄市環保局"
    }
  };
  const slug = opener.dataset.city;
  const city = cities[slug];
  const ntpc = slug === "new-taipei";
  if (!city?.official) { opener.hidden = true; return; }

  if (typeof HTMLDialogElement === "undefined" || !HTMLDialogElement.prototype.showModal) {
    opener.textContent = city.label || city.name + "官方即時地圖";
    opener.addEventListener("click", () => window.open(city.official, "_blank", "noopener,noreferrer"));
    return;
  }
  opener.setAttribute("aria-haspopup", "dialog");

  // 車機採用不同格式，且都以台灣當地時間回報。避免瀏覽器用裝置時區解讀。
  function reportTime(time) {
    const match = /^(\d{4})-?(\d{2})-?(\d{2})[ T](\d{2}):?(\d{2}):?(\d{2})$/.exec(time);
    if (!match) return NaN;
    const [, y, m, d, h, minute, s] = match;
    const local = [y, m, d].join("-") + "T" + [h, minute, s].join(":");
    const date = new Date(local + "Z");
    return Number.isFinite(date.getTime()) && date.toISOString().startsWith(local)
      ? date.getTime() - 8 * 3600000 : NaN;
  }
  const clock = time => new Date(time + 8 * 3600000).toISOString().slice(11, 19);
  const norm = s => s.normalize("NFKC").toLowerCase().replace(/臺/g, "台").replace(/[-\s]/g, "");
  function separation([lat, lon], [y, x]) {
    // Approximate a short straight line locally, even when the map cannot load.
    const meters = Math.hypot((lat - y) * 110600, (lon - x) * 111320 * Math.cos(lat * Math.PI / 180));
    if (meters < 10) return "距清運點直線不到 10 公尺";
    return "距清運點直線約 " + (meters < 1000 ? Math.round(meters / 10) * 10 + " 公尺" : (meters / 1000).toFixed(1) + " 公里");
  }
  const maxAge = city.minutes * 60000;
  function parse(data, now) {
    const rows = Array.isArray(data) ? data : data?.data;
    if (!Array.isArray(rows)) throw new Error("Unexpected format");
    // The relay's fetch time and each truck's GPS time have independent deadlines.
    let expires = Infinity;
    if (ntpc) {
      const checked = Date.parse(data.checked);
      if (data.ok !== true || !/(Z|[+-]\d{2}:\d{2})$/.test(data.checked) ||
          !Number.isFinite(checked) || checked > now) throw new Error("Invalid GPS snapshot");
      expires = checked + maxAge;
      if (expires <= now) return { cars: [], empty: "整批回報已過期，暫不顯示位置。請稍後再更新。" };
    }
    const cars = new Map();
    const latest = ntpc ? reportTime(data.lastReport) : NaN;
    let outdated = latest + maxAge <= now ? latest : 0;
    for (const row of rows) {
      const car = String(row?.car ?? "").trim();
      if (!car) continue;
      const lat = ntpc ? row.latitude : Number(row.Y ?? row.y);
      const lon = ntpc ? row.longitude : Number(row.X ?? row.x);
      if (ntpc && (!Number.isFinite(lat) || !Number.isFinite(lon) ||
          !/^\d{6}$/.test(row.lineid) || typeof row.cityname !== "string" || !row.cityname.trim())) continue;
      if (!(lat > 21.8 && lat < 25.5 && lon > 119.8 && lon < 122.1)) continue;
      const time = reportTime(row.time);
      if (!Number.isFinite(time) || time > now) continue;
      if (now - time >= maxAge) { outdated = Math.max(outdated, time); continue; }
      const identity = norm(car);
      if (!identity || (cars.has(identity) && cars.get(identity).time >= time)) continue;
      const route = String(row.lineid ?? row.linid ?? "").trim();
      const area = ntpc ? row.cityname.trim() : "";
      const location = String(row.location ?? "").trim();
      cars.set(identity, { car, route, area, location, time, coords: [lat, lon], key: norm([car, route, area, location].join("|")) });
    }
    const empty = outdated ? "市府最新回報為 " + new Date(outdated + 8 * 3600000).toISOString().slice(0, 19).replace("T", " ") + "，已過期，暫不顯示位置。"
      : !rows.length ? "目前市府沒有提供車輛回報。"
      : "目前沒有時間與座標都有效的回報，請稍後再試。";
    return { cars: [...cars.values()].sort((a, b) => b.time - a.time), empty, expires };
  }

  async function loadMap() {
    if (!window.TrashStreets) {
      await new Promise((resolve, reject) => {
        const tag = document.createElement("script");
        tag.src = "assets/streets.js?v=c7ff5ea81ee8";
        tag.onload = resolve;
        tag.onerror = reject;
        document.head.append(tag);
      });
    }
    return TrashStreets.load();
  }

  opener.addEventListener("click", () => openFleet(opener));
  document.getElementById("detail")?.addEventListener("click", event => {
    const trigger = event.target.closest(ntpc ? "button[data-live-line]" : "button[data-live-plate]");
    if (!trigger || (window.RegionalSchedule && !window.RegionalSchedule.useful())) return;
    if (ntpc && (!/^\d{6}$/.test(trigger.dataset.liveLine) || !trigger.dataset.liveArea)) return;
    openFleet(trigger);
  });
  function openFleet(trigger) {
    const { livePlate: plate = "", liveLine: line, liveArea: area } = trigger.dataset;
    const { liveStop: stopName, liveAt: scheduledTime, liveLat, liveLon } = trigger.dataset;
    const lat = Number(liveLat), lon = Number(liveLon);
    const stop = line && lat > 24.5 && lat < 25.5 && lon > 120.9 && lon < 122.1 ? [lat, lon] : null;
    let routeOnly = Boolean(line);
    const dialog = document.createElement("dialog");
    dialog.className = "live-dialog";
    dialog.setAttribute("aria-labelledby", "liveTitle");
    dialog.setAttribute("aria-describedby", "liveHint");
    dialog.innerHTML = [
      '<div class="live-head"><h2 id="liveTitle"></h2><button id="liveClose" type="button" aria-label="關閉車輛位置" autofocus>',
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>',
      '<p id="liveHint"></p>',
      '<div class="live-tools"><div id="liveLine" hidden></div>',
      '<input type="search" id="liveSearch" placeholder="搜尋車號或地點" aria-label="搜尋車號、編號或地點" autocomplete="off" enterkeyhint="search">',
      '<button type="button" id="liveScope" hidden></button>',
      '<button type="button" id="liveRefresh"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10a8 8 0 1 0-.9 6M20 4v6h-6"/></svg>更新</button></div>',
      '<div class="live-controls"><p id="liveStatus" role="status"></p>',
      '<label><input type="checkbox" id="liveWatch" autocomplete="off"> ' + (ntpc ? '每 3 分鐘更新' : '每分鐘更新') + '</label></div>',
      '<div id="liveMap" aria-label="車輛回報地圖" role="region" hidden></div>',
      '<p id="liveMapError" hidden>地圖暫時無法載入，仍可查看下方的回報清單。</p>',
      '<div id="liveList" role="region" aria-label="車輛回報清單"></div>',
      '<div id="liveFallback" hidden><p>沒有回報不代表停收，請依班表準備。</p>',
      '<button id="liveBack" type="button">回清運點班表</button></div>',
      '<div class="live-links"><a target="_blank" rel="noopener noreferrer">市府開放資料</a>',
      '<a target="_blank" rel="noopener noreferrer"></a></div>'
    ].join("");
    const get = id => dialog.querySelector("#" + id);
    const stage = get("liveMap"), list = get("liveList"), status = get("liveStatus");
    const query = get("liveSearch"), refresh = get("liveRefresh");
    query.value = plate;
    if (ntpc) {
      query.placeholder = line ? "車號或地點" : "車號、行政區或回報地點";
      query.setAttribute("aria-label", "搜尋車號、行政區、路線編號或回報地點");
      get("liveBack").textContent = line ? "回清運點班表" : "回班表查詢";
      get("liveBack").onclick = () => dialog.close();
    }
    if (line) {
      const label = get("liveLine"), scope = get("liveScope");
      const name = document.createElement("strong"), meta = document.createElement("small");
      name.textContent = stopName || area;
      const route = document.createElement("span");
      route.textContent = area + " · " + line;
      meta.append(route);
      if (scheduledTime) {
        const time = document.createElement("span");
        time.id = "liveScheduledTime";
        time.textContent = "表定 " + scheduledTime;
        meta.append(time);
      }
      label.append(name, meta);
      scope.hidden = false;
      function showScope() {
        label.hidden = !routeOnly;
        query.hidden = routeOnly;
        scope.textContent = routeOnly ? "看全市" : "回此路線";
        showHint();
      }
      showScope();
      scope.addEventListener("click", () => {
        routeOnly = !routeOnly;
        query.value = "";
        selected = null;
        showScope();
        if (cars.length) render();
      });
    }
    const exactPlate = () => plate && norm(query.value) === norm(plate);
    get("liveTitle").textContent = ntpc ? "新北垃圾車位置" : city.name + "車輛回報位置";
    function showHint() {
      const hint = get("liveHint");
      hint.textContent = "GPS 回報可能延遲，滿 " + city.minutes + " 分鐘即隱藏。";
      const note = document.createElement("span");
      const today = new Date(Date.now() + 8 * 3600000);
      const holiday = window.Spring2027?.special(slug, today) && window.Spring2027.note(slug, today);
      const time = get("liveScheduledTime");
      if (time) time.hidden = !!holiday;
      get("liveFallback").querySelector("p").textContent = holiday
        ? "車輛回報不能確認本站今天是否收運，請查看春節公告。"
        : "沒有回報不代表停收，請依班表準備。";
      note.textContent = holiday || (routeOnly && stop ? "直線距離僅供參考，倒數依班表計算。" :
        (plate ? "車輛可能臨時調度，" : "") + "時間以台灣為準，倒數依班表計算。");
      hint.append(note);
    }
    if (!line) showHint();
    const [source, official] = dialog.querySelectorAll(".live-links a");
    source.href = city.source;
    official.href = city.official;
    official.textContent = city.label;
    document.body.append(dialog);
    dialog.showModal();

    const watch = get("liveWatch");
    watch.checked = false;
    const truck = document.querySelector(".skyline .mini-truck");
    let map, markers, controller, expiry, library, timer, observer;
    let cars = [], shown = [], selected = null, snapshotExpiry = Infinity;
    // A slow device clock must not extend a report beyond the relay's five-minute window.
    let serverStart = 0;
    const reportNow = () => Math.max(Date.now(), serverStart + performance.now());
    const buttons = new Map();
    function removeMap() {
      observer?.disconnect();
      map?.remove();
      map = markers = null;
      stage.hidden = true;
      get("liveMapError").hidden = true;
    }
    function frameRoute() {
      const points = selected ? [selected.coords] : shown.map(c => c.coords);
      // Leave room for the zoom control and map credits without compressing a short landscape view.
      const compact = map.getSize().y < 200;
      map.fitBounds([stop, ...points], { paddingTopLeft: [64, compact ? 28 : 56],
        paddingBottomRight: [40, compact ? 44 : 60], maxZoom: 18, animate: false });
    }
    function select(car, fromMap) {
      if (reportNow() >= Math.min(snapshotExpiry, car.time + maxAge)) { expire(); return; }
      buttons.get(selected)?.setAttribute("aria-pressed", "false");
      selected = car;
      const button = buttons.get(car);
      button.setAttribute("aria-pressed", "true");
      if (fromMap) {
        list.scrollTop += button.getBoundingClientRect().top - list.getBoundingClientRect().top - 1;
        button.focus({ preventScroll: true });
      }
      if (!map) return;
      if (routeOnly && stop) frameRoute();
      else map.setView(car.coords, Math.max(map.getZoom(), 16), { animate: false });
      if (!fromMap) stage.scrollIntoView({ block: "nearest" });
    }

    function drawVehicles() {
      if (!map || !shown.length) return;
      markers.clearLayers();
      const groups = TrashStreets.groups(map, shown, 58, 50);
      if (routeOnly && stop) {
        const point = map.project(stop);
        const near = groups.find(({ position }) => Math.abs(position.x - point.x) < 56 && Math.abs(position.y - point.y) < 56);
        // Keep the stop label on the opposite side of a nearby truck.
        const above = near && near.position.y > point.y + 1;
        const gap = near ? Math.max(8, 28 - Math.abs(near.position.y - point.y)) : 8;
        library.marker(stop, {
          icon: library.divIcon({ html: "清運點", className: "fleet-stop" + (above ? " above" : ""),
            iconSize: [58, 26], iconAnchor: [29, above ? 26 + gap : -gap] }),
          interactive: false, keyboard: false, zIndexOffset: 300
        }).addTo(markers);
        library.circleMarker(stop, { radius: 5, color: "#fff", weight: 2, fillColor: "#24577b",
          fillOpacity: 1, interactive: false }).addTo(markers);
      }
      for (const { group, position } of groups) {
        const picked = group.includes(selected);
        const car = picked ? selected : group[0];
        const cluster = group.length > 1 && !picked;
        const button = document.createElement("button");
        button.type = "button";
        button.className = cluster ? "fleet-count" : "fleet-truck";
        if (cluster) {
          button.textContent = group.length + " 輛";
          button.setAttribute("aria-label", button.textContent + "車，放大查看");
        } else {
          if (truck) button.append(truck.cloneNode(true));
          else button.textContent = "車";
          button.setAttribute("aria-label", car.car + " · 回報 " + clock(car.time));
          button.setAttribute("aria-pressed", String(picked));
        }
        const pin = library.marker(picked ? car.coords : map.unproject(position), {
          icon: library.divIcon({ html: button, className: "fleet-marker", iconSize: [52, 44] }),
          keyboard: false, zIndexOffset: picked ? 500 : 0
        }).addTo(markers);
        if (picked && !(routeOnly && shown.length === 1)) {
          const label = document.createElement("strong");
          label.textContent = car.car + " · " + clock(car.time);
          pin.bindTooltip(label, { direction: "top", offset: [0, -18], permanent: true }).openTooltip();
        }
        button.onclick = e => {
          e.stopPropagation();
          if (cluster && map.getZoom() < map.getMaxZoom()) {
            map.setView(pin.getLatLng(), Math.min(map.getZoom() + 2, map.getMaxZoom()), { animate: false });
            stage.focus({ preventScroll: true });
          } else select(car, true);
        };
      }
    }
    function draw(keepView = false) {
      if (!library || !shown.length || !dialog.open) return;
      stage.hidden = false;
      if (!map) {
        map = library.map(stage, {
          scrollWheelZoom: false, zoomAnimation: false, fadeAnimation: false, zoomControl: false, maxZoom: 19, minZoom: 7
        });
        library.control.zoom({ zoomInTitle: "放大地圖", zoomOutTitle: "縮小地圖" }).addTo(map);
        const current = map;
        TrashStreets.add(map, failed => { if (map === current) get("liveMapError").hidden = !failed; });
        markers = library.layerGroup().addTo(map);
        map.on("moveend", drawVehicles);
        observer = new ResizeObserver(() => {
          if (map !== current) return;
          map.invalidateSize({ animate: false });
          if (routeOnly && stop && shown.length) frameRoute();
        });
        observer.observe(stage);
        keepView = false;
      }
      if (routeOnly && stop) {
        const bounds = keepView && map.getBounds().pad(-0.15);
        if (bounds && bounds.contains(stop) && (selected ? bounds.contains(selected.coords) :
            shown.some(car => bounds.contains(car.coords)))) drawVehicles();
        else frameRoute();
      } else if (selected) {
        if (keepView && map.getBounds().contains(selected.coords)) drawVehicles();
        else map.setView(selected.coords, Math.max(map.getZoom() || 0, 16), { animate: false });
      } else if (keepView) drawVehicles();
      else map.fitBounds(shown.map(car => car.coords), { padding: [30, 40], maxZoom: 15, animate: false });
    }
    function summary() {
      list.hidden = !shown.length;
      get("liveFallback").hidden = !ntpc || !!shown.length || !routeOnly;
      if (shown.length) {
        status.textContent = shown.length + " 輛車 · 最新回報 " + clock(shown[0].time);
      } else {
        removeMap();
        status.textContent = routeOnly ? "這條路線近 " + city.minutes + " 分鐘沒有車輛回報。" :
          exactPlate() ? "這個車號最近沒有回報。清除車號可查看其他車輛。" :
          "找不到符合的車輛，請試試部分車號或路名。";
      }
    }
    function render(keepView = false) {
      const terms = query.value.trim().split(/\s+/).map(norm);
      shown = routeOnly ? cars.filter(car => car.route === line && car.area === area) :
        exactPlate() ? cars.filter(car => norm(car.car) === norm(plate)) :
        cars.filter(car => terms.every(term => car.key.includes(term)));
      const visible = new Set(shown);
      if (!visible.has(selected)) selected = null;
      for (const [car, button] of buttons) {
        button.hidden = !visible.has(car);
        if (car.distance) car.distance.hidden = !routeOnly;
        button.setAttribute("aria-pressed", String(car === selected));
      }
      if (!keepView) list.scrollTop = 0;
      summary();
      draw(keepView);
    }
    function clear() {
      clearTimeout(expiry);
      cars = shown = [];
      selected = null;
      buttons.clear();
      list.replaceChildren();
      removeMap();
      get("liveFallback").hidden = !ntpc;
    }
    function expire() {
      clearTimeout(expiry);
      const now = reportNow();
      const previousCount = cars.length;
      while (cars.length && cars[cars.length - 1].time + maxAge <= now) {
        const old = cars.pop();
        buttons.get(old).remove();
        buttons.delete(old);
        if (selected === old) selected = null;
      }
      if (!cars.length || now >= snapshotExpiry) {
        clear();
        query.disabled = true;
        status.textContent = "回報已過期，請按「更新」重新查詢。";
        return;
      }
      // 只移除過期的點，避免在使用者閱讀或拖曳地圖時重設位置。
      if (previousCount !== cars.length) {
        shown = shown.filter(car => buttons.has(car));
        summary();
        drawVehicles();
      }
      let next = Math.min(snapshotExpiry, cars[cars.length - 1].time + maxAge);
      if (ntpc) {
        for (const car of cars) {
          const minutes = Math.floor((now - car.time) / 60000);
          const label = minutes ? minutes + " 分鐘前" : "1 分鐘內";
          const age = car.age;
          if (age.textContent !== label) age.textContent = label;
          next = Math.min(next, car.time + (minutes + 1) * 60000);
        }
      }
      expiry = setTimeout(expire, Math.ceil(next - now));
    }
    function schedule() {
      clearTimeout(timer);
      if (dialog.open && watch.checked && !document.hidden && !refresh.disabled) timer = setTimeout(update, (city.pollMinutes || 1) * 60000);
    }
    async function update() {
      clearTimeout(timer);
      if (!dialog.open || refresh.disabled) return;
      if (line && window.RegionalSchedule && !window.RegionalSchedule.useful()) return dialog.close();
      showHint();
      refresh.disabled = true;
      if (!cars.length) {
        get("liveFallback").hidden = true;
        query.disabled = true;
        status.textContent = "正在讀取市府車輛回報…";
      }
      controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetch(city.api, {
          signal: controller.signal, credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer"
        });
        if (!response.ok) throw new Error("Feed unavailable");
        const serverTime = Date.parse(response.headers.get("Date"));
        // HTTP dates have only second precision. Prefer expiring up to a second early.
        if (ntpc && Number.isFinite(serverTime)) serverStart = serverTime + 999 - performance.now();
        const payload = parse(await response.json(), reportNow());
        if (!dialog.open) return;
        if (!payload.cars.length) { clear(); status.textContent = payload.empty; return; }
        const previous = selected?.car, keepView = !!map, offset = list.scrollTop;
        const focused = list.contains(document.activeElement);
        buttons.clear();
        list.replaceChildren();
        cars = payload.cars;
        snapshotExpiry = payload.expires;
        selected = cars.find(c => c.car === previous) || null;
        for (const car of cars) {
          const button = document.createElement("button");
          button.type = "button";
          const plate = document.createElement("strong"), at = document.createElement("time"), detail = document.createElement("span");
          plate.textContent = car.car;
          at.textContent = clock(car.time);
          if (ntpc) {
            car.age = document.createElement("small");
            at.append(" ", car.age);
          }
          // linid in the southern feeds does not identify a timetable route.
          const idLabel = ntpc || slug === "taichung" ? "路線 " : "編號 ";
          detail.textContent = [car.location || car.area, car.route && idLabel + car.route].filter(Boolean).join(" · ");
          button.append(plate, at, detail);
          if (stop && car.route === line && car.area === area) {
            car.distance = document.createElement("span");
            car.distance.className = "fleet-distance";
            car.distance.textContent = separation(stop, car.coords);
            button.append(car.distance);
          }
          button.addEventListener("click", () => select(car, false));
          buttons.set(car, button);
          list.append(button);
        }
        render(keepView);
        if (keepView) list.scrollTop = offset;
        if (focused) (buttons.get(selected) || query).focus({ preventScroll: true });
        expire();
        if (!library) {
          loadMap().then(L => { library = L; draw(); }).catch(() => {
            if (dialog.open && cars.length) { removeMap(); get("liveMapError").hidden = false; }
          });
        }
      } catch {
        clear();
        status.textContent = "暫時無法取得市府車輛回報，請稍後再試或開啟下方官方連結。";
      } finally {
        clearTimeout(timeout);
        refresh.disabled = false;
        query.disabled = !cars.length;
        schedule();
      }
    }
    query.addEventListener("input", () => render());
    watch.addEventListener("change", schedule);
    query.addEventListener("keydown", event => {
      if (!event.isComposing && event.key === "Enter" && shown.length) {
        event.preventDefault();
        buttons.get(shown[0]).focus();
        if (shown.length === 1) select(shown[0], false);
      }
    });
    // 讓原生對話框處理 Escape，避免背後的班表也同時返回上一頁。
    dialog.addEventListener("keydown", event => {
      if (event.key === "Escape") event.stopPropagation();
    });
    refresh.addEventListener("click", update);
    get("liveClose").addEventListener("click", () => dialog.close());
    // The fleet is independent, but a stop lookup relies on the current timetable.
    const main = line && trigger.closest("main[data-region]");
    const availability = main && new MutationObserver(() => {
      if (main.classList.contains("paused")) dialog.close();
    });
    if (availability) availability.observe(main, { attributes: true, attributeFilter: ["class"] });
    const resume = () => { showHint(); if (!document.hidden && cars.length) expire(); schedule(); };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pageshow", resume);
    dialog.addEventListener("close", () => {
      clearTimeout(timer);
      controller?.abort();
      if (availability) availability.disconnect();
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pageshow", resume);
      clear();
      dialog.remove();
      (trigger.isConnected ? trigger : opener).focus({ preventScroll: true });
    }, { once: true });
    update();
  }
})();

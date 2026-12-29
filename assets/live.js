// 車輛動態僅在使用者開啟、按更新或勾選自動更新時讀取，與表定班次、離線資料分開。
(() => {
  const opener = document.getElementById("liveBtn");
  if (!opener) return;
  const cities = {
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
  if (!city?.official) { opener.hidden = true; return; }

  if (typeof HTMLDialogElement === "undefined" || !HTMLDialogElement.prototype.showModal) {
    opener.textContent = city.label || city.name + "官方即時地圖";
    opener.addEventListener("click", () => window.open(city.official, "_blank", "noopener,noreferrer"));
    return;
  }
  opener.setAttribute("aria-haspopup", "dialog");

  // 三市採用不同格式，且都以台灣當地時間回報。避免瀏覽器用裝置時區解讀。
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
  const maxAge = city.minutes * 60000;
  function parse(data) {
    const rows = Array.isArray(data) ? data : data?.data;
    if (!Array.isArray(rows)) throw new Error("Unexpected format");
    const now = Date.now();
    const cars = new Map();
    let outdated = 0;
    for (const row of rows) {
      const car = String(row?.car ?? "").trim();
      if (!car) continue;
      const lat = Number(row.Y ?? row.y), lon = Number(row.X ?? row.x);
      if (!(lat > 21.8 && lat < 25.5 && lon > 119.8 && lon < 122.1)) continue;
      const time = reportTime(row.time);
      if (!Number.isFinite(time) || time > now) continue;
      if (now - time >= maxAge) { outdated = Math.max(outdated, time); continue; }
      const identity = norm(car);
      if (!identity || (cars.has(identity) && cars.get(identity).time >= time)) continue;
      const route = String(row.lineid ?? row.linid ?? "").trim();
      const location = String(row.location ?? "").trim();
      cars.set(identity, { car, route, location, time, coords: [lat, lon], key: norm([car, route, location].join("|")) });
    }
    const empty = !rows.length ? "目前市府沒有提供車輛回報。"
      : outdated ? "市府最新回報為 " + new Date(outdated + 8 * 3600000).toISOString().slice(0, 16).replace("T", " ") + "，已過期，暫不顯示位置。"
      : "目前沒有時間與座標都有效的回報，請稍後再試。";
    return { cars: [...cars.values()].sort((a, b) => b.time - a.time), empty };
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
  if (slug === "taichung" || slug === "kaohsiung") {
    document.getElementById("detail")?.addEventListener("click", event => {
      const trigger = event.target.closest("button[data-live-plate]");
      if (trigger && (!window.RegionalSchedule || window.RegionalSchedule.useful())) openFleet(trigger, trigger.dataset.livePlate);
    });
  }
  function openFleet(trigger, plate = "") {
    const dialog = document.createElement("dialog");
    dialog.className = "live-dialog";
    dialog.setAttribute("aria-labelledby", "liveTitle");
    dialog.innerHTML = [
      '<div class="live-head"><h2 id="liveTitle"></h2><button id="liveClose" type="button" aria-label="關閉車輛位置" autofocus>×</button></div>',
      '<p id="liveHint"></p>',
      '<div class="live-tools"><input type="search" id="liveSearch" placeholder="搜尋車號或地點" aria-label="搜尋車號、編號或地點" autocomplete="off" enterkeyhint="search">',
      '<button type="button" id="liveRefresh">更新</button></div>',
      '<div class="live-controls"><p id="liveStatus" role="status"></p>',
      '<label><input type="checkbox" id="liveWatch"> 每分鐘更新</label></div>',
      '<div id="liveMap" aria-label="車輛回報地圖" role="region" hidden></div>',
      '<p id="liveMapError" hidden>地圖暫時無法載入，仍可查看下方的回報清單。</p>',
      '<div id="liveList" role="region" aria-label="車輛回報清單"></div>',
      '<div class="live-links"><a target="_blank" rel="noopener noreferrer">市府開放資料</a>',
      '<a target="_blank" rel="noopener noreferrer"></a></div>'
    ].join("");
    const get = id => dialog.querySelector("#" + id);
    const stage = get("liveMap"), list = get("liveList"), status = get("liveStatus");
    const query = get("liveSearch"), refresh = get("liveRefresh");
    query.value = plate;
    const exactPlate = () => plate && norm(query.value) === norm(plate);
    get("liveTitle").textContent = city.name + "車輛回報位置";
    get("liveHint").textContent = "只顯示近 " + city.minutes + " 分鐘的 GPS 回報。" +
      (plate ? "表定車輛可能臨時調度，請以現場為準。" : "車輛可能已移動，時間以台灣為準。");
    const [source, official] = dialog.querySelectorAll(".live-links a");
    source.href = city.source;
    official.href = city.official;
    official.textContent = city.label;
    document.body.append(dialog);
    dialog.showModal();

    const watch = get("liveWatch");
    const truck = document.querySelector(".skyline .mini-truck");
    let map, markers, controller, expiry, library, timer, observer;
    let cars = [], shown = [], selected = null;
    const buttons = new Map();
    function removeMap() {
      observer?.disconnect();
      map?.remove();
      map = markers = null;
      stage.hidden = true;

    }
    function select(car, fromMap) {
      if (Date.now() >= car.time + maxAge) { expire(); return; }
      buttons.get(selected)?.setAttribute("aria-pressed", "false");
      selected = car;
      const button = buttons.get(car);
      button.setAttribute("aria-pressed", "true");
      if (fromMap) {
        list.scrollTop += button.getBoundingClientRect().top - list.getBoundingClientRect().top - 1;
        button.focus({ preventScroll: true });
      }
      if (!map) return;
      map.setView(car.coords, Math.max(map.getZoom(), 16), { animate: false });
      if (!fromMap) stage.scrollIntoView({ block: "nearest" });
    }

    function drawVehicles() {
      if (!map || !shown.length) return;
      markers.clearLayers();
      for (const { group, position } of TrashStreets.groups(map, shown, 51, 46)) {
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
          icon: library.divIcon({ html: button, className: "fleet-marker", iconSize: [46, 44] }),
          keyboard: false, zIndexOffset: picked ? 500 : 0
        }).addTo(markers);
        if (picked) {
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
        TrashStreets.add(map, failed => { get("liveMapError").hidden = !failed; });
        markers = library.layerGroup().addTo(map);
        map.on("moveend", drawVehicles);
        observer = new ResizeObserver(() => map?.invalidateSize({ animate: false }));
        observer.observe(stage);
        keepView = false;
      }
      if (selected) {
        if (keepView && map.getBounds().contains(selected.coords)) drawVehicles();
        else map.setView(selected.coords, Math.max(map.getZoom() || 0, 16), { animate: false });
      } else if (keepView) drawVehicles();
      else map.fitBounds(shown.map(car => car.coords), { padding: [30, 40], maxZoom: 15, animate: false });
    }
    function summary() {
      list.hidden = !shown.length;
      if (shown.length) {
        status.textContent = shown.length + " 輛車 · 最新回報 " + clock(shown[0].time);
      } else {
        removeMap();
        status.textContent = exactPlate() ? "這個車號最近沒有回報。清除車號可查看其他車輛。" :
          "找不到符合的車輛，請試試部分車號或路名。";
      }
    }
    function render(keepView = false) {
      const terms = query.value.trim().split(/\s+/).map(norm);
      shown = exactPlate() ? cars.filter(car => norm(car.car) === norm(plate)) :
        cars.filter(car => terms.every(term => car.key.includes(term)));
      const visible = new Set(shown);
      if (!visible.has(selected)) selected = null;
      for (const [car, button] of buttons) {
        button.hidden = !visible.has(car);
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
      get("liveMapError").hidden = true;
    }
    function expire() {
      clearTimeout(expiry);
      const now = Date.now();
      const previousCount = cars.length;
      while (cars.length && cars[cars.length - 1].time + maxAge <= now) {
        const old = cars.pop();
        buttons.get(old).remove();
        buttons.delete(old);
        if (selected === old) selected = null;
      }
      if (!cars.length) {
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
      expiry = setTimeout(expire, cars[cars.length - 1].time + maxAge - now);
    }
    function schedule() {
      clearTimeout(timer);
      if (dialog.open && watch.checked && !document.hidden && !refresh.disabled) timer = setTimeout(update, 60000);
    }
    async function update() {
      clearTimeout(timer);
      if (!dialog.open || refresh.disabled) return;
      refresh.disabled = true;
      if (!cars.length) {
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
        const payload = parse(await response.json());
        if (!dialog.open) return;
        if (!payload.cars.length) { clear(); status.textContent = payload.empty; return; }
        const previous = selected?.car, keepView = !!map, offset = list.scrollTop;
        const focused = list.contains(document.activeElement);
        buttons.clear();
        list.replaceChildren();
        cars = payload.cars;
        selected = cars.find(c => c.car === previous) || null;
        for (const car of cars) {
          const button = document.createElement("button");
          button.type = "button";
          const plate = document.createElement("strong"), at = document.createElement("time"), detail = document.createElement("span");
          plate.textContent = car.car;
          at.textContent = clock(car.time);
          // linid in the southern feeds does not identify a timetable route.
          const idLabel = slug === "taichung" ? "路線 " : "編號 ";
          detail.textContent = [car.location, car.route && idLabel + car.route].filter(Boolean).join(" · ");
          button.append(plate, at, detail);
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
    const resume = () => { if (!document.hidden && cars.length) expire(); schedule(); };
    document.addEventListener("visibilitychange", resume);
    dialog.addEventListener("close", () => {
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", resume);
      clear();
      dialog.remove();
      (trigger.isConnected ? trigger : opener).focus({ preventScroll: true });
    }, { once: true });
    update();
  }
})();

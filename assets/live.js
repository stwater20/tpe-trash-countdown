// 車輛動態僅在使用者開啟或按更新時讀取，與表定班次、離線資料分開。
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
    },
    ntpc: {
      name: "新北市", official: "https://crd-rubbish.epd.ntpc.gov.tw/dispPageBox/Ntpcepd/NtpMP.aspx?ddsPageID=MAP"
    }
  };
  const slug = opener.dataset.city;
  const city = cities[slug === "new-taipei" ? "ntpc" : slug];
  if (!city?.official) { opener.hidden = true; return; }

  // 新北的資料端點未提供跨來源讀取，直接前往市府即時地圖。
  if (!city.api || typeof HTMLDialogElement === "undefined" || !HTMLDialogElement.prototype.showModal) {
    opener.textContent = (city.label || city.name + "官方即時地圖") + " ↗";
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
    let outdated = false;
    for (const row of rows) {
      const car = String(row?.car ?? "").trim();
      if (!car) continue;
      const lat = Number(row.Y ?? row.y), lon = Number(row.X ?? row.x);
      if (!(lat > 21.8 && lat < 25.5 && lon > 119.8 && lon < 122.1)) continue;
      const time = reportTime(row.time);
      if (!Number.isFinite(time) || time > now) continue;
      if (now - time >= maxAge) { outdated = true; continue; }
      if (cars.has(car) && cars.get(car).time >= time) continue;
      const route = String(row.lineid ?? row.linid ?? "").trim();
      const location = String(row.location ?? "").trim();
      cars.set(car, { car, route, location, time, point: [lat, lon], key: norm([car, route, location].join("|")) });
    }
    const empty = !rows.length ? "目前市府沒有提供車輛回報。"
      : outdated ? "最近的車輛回報已過期，暫不顯示位置。"
      : "目前沒有時間與座標都有效的回報，請稍後再試。";
    return { cars: [...cars.values()].sort((a, b) => b.time - a.time), empty };
  }

  const assetRoot = new URL("vendor/leaflet/", document.currentScript.src);
  let ready;
  function loadLeaflet() {
    if (ready) return ready;
    if (window.L?.map) return Promise.resolve(window.L);
    function load(file) {
      return new Promise((resolve, reject) => {
        const css = file.endsWith(".css");
        const tag = document.createElement(css ? "link" : "script");
        const url = new URL(file, assetRoot);
        if (css) { tag.rel = "stylesheet"; tag.href = url; }
        else tag.src = url;
        tag.onload = resolve;
        tag.onerror = () => { tag.remove(); reject(new Error("Map unavailable")); };
        document.head.append(tag);
      });
    }
    ready = Promise.all([load("leaflet.css"), load("leaflet.js")]).then(() => window.L)
      .catch(error => { ready = null; throw error; });
    return ready;
  }

  opener.addEventListener("click", () => {
    const dialog = document.createElement("dialog");
    dialog.className = "live-dialog";
    dialog.setAttribute("aria-labelledby", "liveTitle");
    dialog.innerHTML = [
      '<div class="live-head"><h2 id="liveTitle"></h2><button id="liveClose" type="button" aria-label="關閉車輛位置" autofocus>×</button></div>',
      '<p id="liveHint"></p>',
      '<div class="live-tools"><input type="search" id="liveSearch" placeholder="搜尋車號、路線編號或地點" aria-label="搜尋車號、路線編號或地點" autocomplete="off" enterkeyhint="search">',
      '<button type="button" id="liveRefresh">更新</button></div>',
      '<p id="liveStatus" role="status"></p>',
      '<div id="liveMap" aria-label="車輛回報地圖" role="region" hidden></div>',
      '<p id="liveMapError" hidden>地圖暫時無法載入，仍可查看下方的回報清單。</p>',
      '<div id="liveList" role="region" aria-label="車輛回報清單"></div>',
      '<div class="live-links"><a target="_blank" rel="noopener noreferrer">市府開放資料 ↗</a>',
      '<a target="_blank" rel="noopener noreferrer"></a></div>'
    ].join("");
    const get = id => dialog.querySelector("#" + id);
    const stage = get("liveMap"), list = get("liveList"), status = get("liveStatus");
    const query = get("liveSearch"), refresh = get("liveRefresh");
    get("liveTitle").textContent = city.name + "車輛回報位置";
    get("liveHint").textContent = "只顯示近 " + city.minutes + " 分鐘的 GPS 回報。車輛可能已移動，時間以台灣為準。";
    const [source, official] = dialog.querySelectorAll(".live-links a");
    source.href = city.source;
    official.href = city.official;
    official.textContent = city.label + " ↗";
    document.body.append(dialog);
    dialog.showModal();

    let map, markers, controller, expiry, library;
    let cars = [], shown = [], selected = null;
    const buttons = new Map(), pins = new Map();
    function removeMap() {
      map?.remove();
      map = markers = null;
      stage.hidden = true;
      pins.clear();
    }
    function select(car, fromMap) {
      if (Date.now() >= car.time + maxAge) { expire(); return; }
      const old = buttons.get(selected);
      if (old) old.setAttribute("aria-pressed", "false");
      pins.get(selected)?.closeTooltip().setStyle({ fillColor: "#276747" });
      selected = car;
      const button = buttons.get(car);
      button.setAttribute("aria-pressed", "true");
      if (fromMap) {
        button.scrollIntoView({ block: "nearest" });
        button.focus({ preventScroll: true });
      }
      if (!map) return;
      const label = document.createElement("strong");
      label.textContent = car.car + " · " + clock(car.time);
      pins.get(car).setStyle({ fillColor: "#b45815" }).bringToFront().bindTooltip(label, { direction: "top" });
      map.setView(car.point, 16, { animate: false });
      pins.get(car).openTooltip();
      if (fromMap === false) stage.scrollIntoView({ block: "nearest" });
    }
    function draw() {
      if (!library || !shown.length || !dialog.open) return;
      stage.hidden = false;
      if (!map) {
        map = library.map(stage, { scrollWheelZoom: false, zoomAnimation: false, fadeAnimation: false, zoomControl: false });
        library.control.zoom({ zoomInTitle: "放大地圖", zoomOutTitle: "縮小地圖" }).addTo(map);
        library.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
        }).on("tileerror", () => { get("liveMapError").hidden = false; }).addTo(map);
        markers = library.layerGroup().addTo(map);
      }
      markers.clearLayers();
      pins.clear();
      for (const car of shown) {
        const pin = library.circleMarker(car.point, {
          color: "#fff", weight: 2, radius: 7, fillColor: "#276747", fillOpacity: 1
        }).on("click", () => select(car, true)).addTo(markers);
        pins.set(car, pin);
      }
      if (selected) select(selected);
      else map.fitBounds(shown.map(car => car.point), { padding: [18, 18], maxZoom: 15, animate: false });
    }
    function summary() {
      list.hidden = !shown.length;
      if (shown.length) {
        status.textContent = shown.length + " 輛車 · 最新回報 " + clock(shown[0].time);
      } else {
        removeMap();
        status.textContent = "找不到符合的車輛，請試試部分車號或路名。";
      }
    }
    function render() {
      const terms = query.value.trim().split(/\s+/).map(norm);
      shown = cars.filter(car => terms.every(term => car.key.includes(term)));
      const visible = new Set(shown);
      if (!visible.has(selected)) selected = null;
      for (const [car, button] of buttons) {
        button.hidden = !visible.has(car);
        button.setAttribute("aria-pressed", String(car === selected));
      }
      list.scrollTop = 0;
      summary();
      draw();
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
        if (pins.has(old)) markers.removeLayer(pins.get(old));
        pins.delete(old);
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
      }
      expiry = setTimeout(expire, cars[cars.length - 1].time + maxAge - now);
    }
    async function update() {
      clear();
      refresh.disabled = query.disabled = true;
      status.textContent = "正在讀取市府車輛回報…";
      controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetch(city.api, {
          signal: controller.signal, credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer"
        });
        if (!response.ok) throw new Error("Feed unavailable");
        const payload = parse(await response.json());
        if (!dialog.open) return;
        cars = payload.cars;
        if (!cars.length) { status.textContent = payload.empty; return; }
        for (const car of cars) {
          const button = document.createElement("button");
          button.type = "button";
          const plate = document.createElement("strong"), at = document.createElement("time"), detail = document.createElement("span");
          plate.textContent = car.car;
          at.textContent = clock(car.time);
          detail.textContent = [car.location, car.route && "路線 " + car.route].filter(Boolean).join(" · ");
          button.append(plate, at, detail);
          button.addEventListener("click", () => select(car, false));
          buttons.set(car, button);
          list.append(button);
        }
        render();
        expire();
        if (!library) {
          loadLeaflet().then(L => { library = L; draw(); }).catch(() => {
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
      }
    }
    query.addEventListener("input", render);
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
    const resume = () => { if (!document.hidden && cars.length) expire(); };
    document.addEventListener("visibilitychange", resume);
    dialog.addEventListener("close", () => {
      controller?.abort();
      document.removeEventListener("visibilitychange", resume);
      clear();
      dialog.remove();
      opener.focus({ preventScroll: true });
    }, { once: true });
    update();
  });
})();

// Loaded only when the visitor chooses the map view. Coordinates and ranking stay local.
(() => {
  const labels = {
    zh: {
      map: "台北市清運點地圖", zoomIn: "放大", zoomOut: "縮小", fit: "顯示所有結果",
      near: "搜尋這一帶", group: "個清運點", choose: "選擇清運點", close: "關閉",
      help: "拖曳地圖或用方向鍵移動。點數字放大，點綠色標記看倒數。",
      privacy: "底圖由 OpenStreetMap 提供，載入時會傳送目前瀏覽的地圖範圍。",
      failed: "街道底圖暫時無法載入，可切換到清單查看班次。", retry: "重新載入底圖",
      empty: "這些清運點沒有可顯示的座標，請改用清單。",
    },
    en: {
      map: "Taipei collection stops", zoomIn: "Zoom in", zoomOut: "Zoom out", fit: "Show all results",
      near: "Search this area", group: "stops", choose: "Choose a stop", close: "Close",
      help: "Drag or use arrow keys to move. Select a number to zoom in or a green pin to see the countdown.",
      privacy: "Loading the basemap shares the visible map area with OpenStreetMap.",
      failed: "Street map unavailable. Switch to the list to see pickup times.", retry: "Retry map",
      empty: "No coordinates available for these stops. Switch to the list.",
    },
    vi: {
      map: "Bản đồ điểm thu gom Đài Bắc", zoomIn: "Phóng to", zoomOut: "Thu nhỏ", fit: "Xem tất cả",
      near: "Tìm quanh đây", group: "điểm thu gom", choose: "Chọn điểm thu gom", close: "Đóng",
      help: "Kéo hoặc dùng phím mũi tên để di chuyển. Chọn số để phóng to, chọn ghim xanh để xem đếm ngược.",
      privacy: "Khi tải bản đồ, khu vực đang xem được chia sẻ với OpenStreetMap.",
      failed: "Không tải được bản đồ đường phố. Hãy xem lịch trong danh sách.", retry: "Tải lại bản đồ",
      empty: "Những điểm này chưa có tọa độ. Vui lòng xem danh sách.",
    },
    id: {
      map: "Peta titik pengangkutan Taipei", zoomIn: "Perbesar", zoomOut: "Perkecil", fit: "Lihat semua",
      near: "Cari di area ini", group: "titik pengangkutan", choose: "Pilih titik", close: "Tutup",
      help: "Geser atau gunakan tombol panah. Pilih angka untuk memperbesar atau pin hijau untuk melihat hitung mundur.",
      privacy: "Saat peta dimuat, area yang terlihat dibagikan dengan OpenStreetMap.",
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

  // A fixed grid in projected pixels keeps groups steady while panning. Only visible
  // groups become interactive DOM nodes, even for a search across all 12 districts.
  function visibleGroups(map, points) {
    const bounds = map.getBounds();
    const groups = new Map();
    for (const point of points) {
      if (!bounds.contains(point.coords)) continue;
      const { x, y } = map.project(point.coords);
      const key = Math.floor(x / 52) + ":" + Math.floor(y / 52);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(point);
    }
    // Marks near opposite edges of adjacent cells can still overlap. Only compare
    // visible groups here, not every pair of stops in the city.
    const visible = [];
    for (const group of groups.values()) {
      let position = map.project(L.latLngBounds(group.map(p => p.coords)).getCenter());
      for (let i = 0; i < visible.length;) {
        if (position.distanceTo(visible[i].position) >= 41) {
          i++;
          continue;
        }
        const other = visible.splice(i, 1)[0];
        position = position.multiplyBy(group.length).add(other.position.multiplyBy(other.group.length))
          .divideBy(group.length + other.group.length);
        group.push(...other.group);
        i = 0;
      }
      visible.push({ group, position });
    }
    return visible;
  }

  function hide() {
    if (!active) return;
    active.observer?.disconnect();
    active.map?.remove();
    active.container.replaceChildren();
    active = null;
  }

  function show({ container, rows, center, onSelect, onNearby, onClose, lang, selectedStop, getNext }) {
    const previous = active?.map && active.container === container && active.rows === rows
      ? { center: active.map.getCenter(), zoom: active.map.getZoom() } : null;
    hide();
    const copy = labels[lang] || labels.zh;
    const points = [];
    for (const row of rows) {
      const stop = row.group.find(s => Number.isFinite(s[3]) && Number.isFinite(s[4]) && s[3] > 0 && s[4] > 0);
      if (stop) points.push({ row, coords: [stop[4], stop[3]], stop });
    }
    if (!points.length || !window.L) {
      container.replaceChildren(element("p", "map-notice", points.length ? copy.failed : copy.empty));
      active = { container };
      return;
    }

    const stage = element("div", "stop-map-stage");
    stage.setAttribute("role", "region");
    stage.setAttribute("aria-label", copy.map);
    const tools = element("div", "stop-map-actions");
    const fit = element("button", "btn map", copy.fit);
    const near = element("button", "btn", copy.near);
    tools.append(fit);
    if (onNearby) tools.append(near);
    if (onClose) {
      const collapse = element("button", "btn map map-collapse", "×");
      collapse.setAttribute("aria-label", copy.close + " · " + copy.map);
      collapse.onclick = onClose;
      tools.append(collapse);
    }
    const choices = element("div", "stop-map-choices");
    const notice = element("div", "map-notice");
    notice.setAttribute("role", "status");
    const retry = element("button", "map-retry", copy.retry);
    notice.append(element("span", "", copy.failed), retry);
    choices.hidden = notice.hidden = true;
    container.replaceChildren(tools, stage, notice, choices,
      element("p", "stop-map-help", copy.help), element("p", "stop-map-privacy", copy.privacy));

    const map = L.map(stage, {
      zoomControl: false, scrollWheelZoom: false, minZoom: 10, maxZoom: 19,
      maxBounds: [[24.88, 121.36], [25.26, 121.75]], maxBoundsViscosity: 1,
      zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false,
    });
    active = { map, rows, container };
    map.attributionControl.setPrefix(false);
    L.control.zoom({ zoomInTitle: copy.zoomIn, zoomOutTitle: copy.zoomOut }).addTo(map);
    const bounds = L.latLngBounds(points.map(point => point.coords));
    const hasCenter = Array.isArray(center) && center.every(Number.isFinite) && center.length === 2
      && map.options.maxBounds.contains(center);
    if (hasCenter) bounds.extend(center);
    const fitResults = () => map.fitBounds(bounds, { padding: [27, 27], maxZoom: 17, animate: false });
    const selected = points.find(point => point.row.group.includes(selectedStop));
    if (previous) map.setView(previous.center, previous.zoom);
    else if (selected && !hasCenter) map.setView(selected.coords, 17);
    else fitResults();
    fit.onclick = fitResults;
    if (onNearby) {
      const target = L.marker(map.getCenter(), {
        icon: L.divIcon({ className: "stop-map-target", iconSize: [16, 16] }),
        interactive: false, keyboard: false, zIndexOffset: -1000,
      }).addTo(map);
      map.on("move", () => target.setLatLng(map.getCenter()));
      near.onclick = () => {
        const { lat, lng } = map.getCenter();
        onNearby([lat, lng]);
      };
    }
    if (hasCenter) {
      L.circleMarker(center, {
        radius: 6, color: "#fff", weight: 2, fillColor: "#225cad", fillOpacity: 1, interactive: false,
      }).addTo(map);
    }

    const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
      referrerPolicy: "origin", maxZoom: 19, updateWhenIdle: true, noWrap: true,
    });
    tiles.on("tileerror", ({ tile }) => {
      tile.classList.add("map-tile-error");
      notice.hidden = false;
    });
    tiles.on("load", () => {
      notice.hidden = !stage.querySelector(".map-tile-error");
    });
    retry.onclick = () => { notice.hidden = true; tiles.redraw(); };
    tiles.addTo(map);

    const markers = L.layerGroup().addTo(map);
    function choose(point, button) {
      selectedStop = point.stop;
      choices.hidden = true;
      stage.querySelector(".map-picked")?.classList.remove("map-picked");
      button.classList.add("map-picked");
      onSelect(point.row);
    }

    // Some official stops share coordinates. All must remain reachable at full zoom.
    function showChoices(group, markerButton) {
      const close = element("button", "map-close", copy.close);
      close.onclick = () => { choices.hidden = true; stage.focus({ preventScroll: true }); };
      choices.replaceChildren(close, element("strong", "", copy.choose));
      for (const point of group) {
        const button = element("button", "map-choice", point.stop[0]);
        button.onclick = () => choose(point, markerButton);
        choices.append(button);
      }
      choices.hidden = false;
      choices.querySelector(".map-choice").focus();
    }

    function draw() {
      markers.clearLayers();
      choices.hidden = true;
      for (const { group, position } of visibleGroups(map, points)) {
        const point = group[0];
        const multiple = group.length > 1;
        const location = map.unproject(position);
        const next = !multiple && getNext ? getNext(point.row) : "";
        const label = multiple ? group.length + " " + copy.group
          : point.stop[0] + " · " + (next || point.row.group.map(s => s[2]).join(" / "));
        const button = element("button", multiple ? "map-cluster" : "map-pin", multiple ? String(group.length) : "");
        button.setAttribute("aria-label", label);
        button.title = label;
        if (selectedStop && group.some(p => p.row.group.includes(selectedStop))) button.classList.add("map-picked");
        const marker = L.marker(location, {
          icon: L.divIcon({ html: button, className: "map-marker", iconSize: [40, 40] }),
          keyboard: false, riseOnHover: true,
        });
        button.onclick = event => {
          event.stopPropagation();
          if (!multiple) return choose(point, button);
          if (map.getZoom() === map.getMaxZoom()) return showChoices(group, button);
          map.setView(location, Math.min(map.getZoom() + 2, map.getMaxZoom()), { animate: false });
          stage.focus({ preventScroll: true });
        };
        marker.addTo(markers);
      }
    }
    map.on("moveend", draw);
    active.select = stop => {
      if (selectedStop === stop) return;
      selectedStop = stop;
      const match = points.find(point => point.row.group.includes(stop));
      if (match && !map.getBounds().contains(match.coords)) map.panTo(match.coords, { animate: false });
      else draw();
    };
    active.refresh = () => {
      if (choices.hidden && !stage.contains(document.activeElement)) draw();
    };
    draw();
    if (window.ResizeObserver) {
      active.observer = new ResizeObserver(() => map.invalidateSize({ animate: false }));
      active.observer.observe(stage);
    }
  }

  window.TrashMap = { show, hide, select: stop => active?.select?.(stop), refresh: () => active?.refresh?.() };
})();

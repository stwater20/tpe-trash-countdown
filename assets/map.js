// Loaded only when the visitor chooses the map view. Coordinates and ranking stay local.
(() => {
  const labels = {
    zh: {
      map: "台北市清運點地圖", zoomIn: "放大", zoomOut: "縮小", fit: "顯示全部",
      near: "搜尋這一帶", group: "個清運點", choose: "選擇清運點", close: "關閉",
      selected: "已選", next: "下一班", countdown: "查看倒數",
      schedule: "表定清運點，未提供車輛即時位置。",
      help: "點數字放大，點圖釘看倒數。可拖曳或用方向鍵移動。",
      privacy: "OpenStreetMap 會收到地圖瀏覽範圍。",
      failed: "街道底圖暫時無法載入，可切換到清單查看班次。", retry: "重新載入底圖",
      empty: "這些清運點沒有可顯示的座標，請改用清單。",
    },
    en: {
      map: "Taipei collection stops", zoomIn: "Zoom in", zoomOut: "Zoom out", fit: "Show all",
      near: "Search this area", group: "stops", choose: "Choose a stop", close: "Close",
      selected: "Selected", next: "Next pickup", countdown: "View countdown",
      schedule: "Scheduled stops only. Live truck locations are unavailable.",
      help: "Numbers zoom in. Pins show countdowns. Drag or use arrow keys to move.",
      privacy: "OpenStreetMap receives the visible map area.",
      failed: "Street map unavailable. Switch to the list to see pickup times.", retry: "Retry map",
      empty: "No coordinates available for these stops. Switch to the list.",
    },
    vi: {
      map: "Bản đồ điểm thu gom Đài Bắc", zoomIn: "Phóng to", zoomOut: "Thu nhỏ", fit: "Xem tất cả",
      near: "Tìm quanh đây", group: "điểm thu gom", choose: "Chọn điểm thu gom", close: "Đóng",
      selected: "Đã chọn", next: "Lượt tiếp theo", countdown: "Xem đếm ngược",
      schedule: "Chỉ hiển thị điểm thu gom theo lịch, không có vị trí xe theo thời gian thực.",
      help: "Chọn số để phóng to, ghim để xem đếm ngược. Kéo hoặc dùng phím mũi tên để di chuyển.",
      privacy: "OpenStreetMap nhận thông tin khu vực đang xem.",
      failed: "Không tải được bản đồ đường phố. Hãy xem lịch trong danh sách.", retry: "Tải lại bản đồ",
      empty: "Những điểm này chưa có tọa độ. Vui lòng xem danh sách.",
    },
    id: {
      map: "Peta titik pengangkutan Taipei", zoomIn: "Perbesar", zoomOut: "Perkecil", fit: "Lihat semua",
      near: "Cari di area ini", group: "titik pengangkutan", choose: "Pilih titik", close: "Tutup",
      selected: "Dipilih", next: "Jadwal berikutnya", countdown: "Lihat hitung mundur",
      schedule: "Hanya titik terjadwal. Lokasi truk secara langsung tidak tersedia.",
      help: "Pilih angka untuk memperbesar, pin untuk hitung mundur. Geser atau gunakan tombol panah.",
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

  function show({ container, rows, center, onSelect, onNearby, onClose, lang, selectedStop, getNext, regionName }) {
    const previous = active?.map && active.container === container && active.rows === rows
      ? { center: active.map.getCenter(), zoom: active.map.getZoom() } : null;
    hide();
    const copy = regionName ? { ...labels.zh, map: regionName + "清運點地圖" } : labels[lang] || labels.zh;
    const points = [];
    const hasCoords = s => Number.isFinite(s[3]) && Number.isFinite(s[4]) && s[3] > 0 && s[4] > 0;
    const names = new Set(), repeated = new Set();
    for (const row of rows) {
      const stop = row.group.includes(selectedStop) && hasCoords(selectedStop) ? selectedStop : row.group.find(hasCoords);
      if (!stop) continue;
      if (names.has(stop[0])) repeated.add(stop[0]);
      names.add(stop[0]);
      points.push({ row, coords: [stop[4], stop[3]], stop });
    }
    const nameOf = ({ stop }) => repeated.has(stop[0]) ? stop[0] + " · " + stop[1] : stop[0];
    if (!points.length || !window.L) {
      container.replaceChildren(element("p", "map-notice", points.length ? copy.failed : copy.empty));
      active = { container };
      return;
    }

    const stage = element("div", "stop-map-stage");
    stage.setAttribute("role", "region");
    stage.setAttribute("aria-label", copy.map);
    const help = element("p", "stop-map-help");
    help.append(element("strong", "", copy.schedule), " " + copy.help);
    help.id = "stop-map-instructions";
    stage.setAttribute("aria-describedby", help.id);
    const frame = element("div", "stop-map-frame");
    const summary = element("button", "stop-map-summary");
    summary.title = copy.countdown;
    summary.setAttribute("aria-live", "polite");
    summary.setAttribute("aria-atomic", "true");
    const address = element("strong", "map-address");
    const time = element("b", "map-time");
    summary.append(element("span", "map-selected", copy.selected), address,
      element("span", "map-next-label", copy.next), time);
    frame.append(stage, summary);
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
    container.replaceChildren(tools, frame, choices, notice, help, element("p", "stop-map-privacy", copy.privacy));

    const map = L.map(stage, {
      zoomControl: false, scrollWheelZoom: false, minZoom: regionName ? 7 : 10, maxZoom: 19,
      maxBounds: regionName ? [[21, 118], [27, 123]] : [[24.88, 121.36], [25.26, 121.75]], maxBoundsViscosity: 1,
      zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false,
    });
    active = { map, rows, container };
    map.attributionControl.setPrefix(false);
    L.control.zoom({ zoomInTitle: copy.zoomIn, zoomOutTitle: copy.zoomOut }).addTo(map);
    const bounds = L.latLngBounds(points.map(point => point.coords));
    const hasCenter = Array.isArray(center) && center.every(Number.isFinite) && center.length === 2
      && map.options.maxBounds.contains(center);
    if (hasCenter) bounds.extend(center);
    const fitResults = () => map.fitBounds(bounds, { padding: [30, 34], maxZoom: 17, animate: false });
    const findPoint = stop => stop && points.find(point => point.row.group.includes(stop));
    let selected = findPoint(selectedStop);
    summary.onclick = () => { if (selected) onSelect(selected.row); };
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
    const visible = new Map();
    const choiceTimes = new Map();
    const nextTime = ({ row }) => getNext?.(row) || row.group.map(s => s[2]).join(" / ");
    // Update text in place so a minute tick never moves focus or shuts a chooser.
    function refresh() {
      summary.hidden = !selected;
      if (selected) {
        const next = nextTime(selected);
        if (address.textContent !== nameOf(selected)) address.textContent = nameOf(selected);
        if (time.textContent !== next) time.textContent = next;
      }
      for (const [button, { group, chooseGroup }] of visible) {
        const picked = !!selected && group.includes(selected);
        const action = chooseGroup ? copy.choose : copy.zoomIn;
        let label = group.length > 1 ? group.length + " " + copy.group + " · " + action
          : nameOf(group[0]) + " · " + nextTime(group[0]);
        if (picked) {
          if (group.length > 1) label += " · " + nameOf(selected);
          button.setAttribute("aria-current", "location");
        } else button.removeAttribute("aria-current");
        button.classList.toggle("map-picked", picked);
        button.setAttribute("aria-label", label);
        button.title = label;
      }
      for (const [time, point] of choiceTimes) time.textContent = nextTime(point);
    }
    function hideChoices() {
      choices.hidden = true;
      choices.replaceChildren();
      choiceTimes.clear();
    }
    function choose(point) {
      selected = point;
      hideChoices();
      refresh();
      onSelect(point.row);
    }

    // Zooming cannot separate stops that have identical coordinates.
    function showChoices(group, markerButton) {
      const close = element("button", "map-close", copy.close);
      close.onclick = () => { hideChoices(); markerButton.focus(); };
      choices.onkeydown = event => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          close.click();
        }
      };
      choiceTimes.clear();
      choices.replaceChildren(close, element("strong", "", copy.choose));
      for (const point of group) {
        const button = element("button", "map-choice", nameOf(point));
        const time = element("b", "map-time", nextTime(point));
        choiceTimes.set(time, point);
        button.append(time);
        if (point === selected) button.setAttribute("aria-current", "location");
        button.onclick = () => { markerButton.focus({ preventScroll: true }); choose(point); };
        choices.append(button);
      }
      choices.hidden = false;
      (choices.querySelector("[aria-current]") || choices.querySelector(".map-choice")).focus();
    }

    function draw() {
      markers.clearLayers();
      visible.clear();
      hideChoices();
      for (const { group, position } of visibleGroups(map, points)) {
        const point = group[0];
        const multiple = group.length > 1;
        const location = map.unproject(position);
        const chooseGroup = multiple && (map.getZoom() === map.getMaxZoom()
          || group.every(p => p.coords[0] === point.coords[0] && p.coords[1] === point.coords[1]));
        const button = element("button", multiple ? "map-cluster" : "map-pin", multiple ? String(group.length) : "");
        visible.set(button, { group, chooseGroup });
        const marker = L.marker(location, {
          icon: L.divIcon({
            html: button, className: "map-marker", iconSize: [40, 40], iconAnchor: [20, multiple ? 20 : 30],
          }),
          keyboard: false, riseOnHover: true,
        });
        button.onclick = event => {
          event.stopPropagation();
          if (!multiple) return choose(point);
          if (chooseGroup) return showChoices(group, button);
          // Keep the chosen group within reach, including on a short phone screen.
          const area = L.latLngBounds(group.map(p => p.coords));
          const zoom = Math.max(map.getZoom() + 1, map.getBoundsZoom(area, false, [60, 68]));
          map.setView(area.getCenter(), Math.min(map.getZoom() + 3, zoom), { animate: false });
          stage.focus({ preventScroll: true });
        };
        marker.addTo(markers);
      }
      refresh();
    }
    map.on("moveend", draw);
    active.select = stop => {
      const match = findPoint(stop);
      const moved = match && hasCoords(stop) && (match.coords[0] !== stop[4] || match.coords[1] !== stop[3]);
      if (selected === match && !moved) return;
      if (moved) match.coords = [stop[4], stop[3]];
      const changed = selected !== match;
      selected = match;
      hideChoices();
      if (match && (!map.getBounds().contains(match.coords) || (changed && map.getZoom() < 17))) {
        map.setView(match.coords, Math.max(17, map.getZoom()), { animate: false });
      } else if (moved) draw();
      else refresh();
    };
    active.refresh = refresh;
    draw();
    if (window.ResizeObserver) {
      active.observer = new ResizeObserver(() => map.invalidateSize({ animate: false }));
      active.observer.observe(stage);
    }
  }

  window.TrashMap = { show, hide, select: stop => active?.select?.(stop), refresh: () => active?.refresh?.() };
})();

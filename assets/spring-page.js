// Keep city links shareable. Without JS the three schedules and all stations
// are still ordinary HTML, including the dates and the original notices.
(() => {
  const get = id => document.getElementById(id);
  const tabs = [...get("springCities").querySelectorAll("a")];
  const dayInTaiwan = () => new Date(Date.now() + 28800000).toISOString().slice(0, 10);
  const stationDate = day => day >= "2027-02-04" && day <= "2027-02-09";
  const selectedCity = () => tabs.find(a => a.hash === location.hash) || tabs[location.hash === "#stations" ? 1 : 0];
  function showCity(link) {
    for (const tab of tabs) {
      get(tab.hash.slice(1)).hidden = tab !== link;
      if (tab === link) tab.setAttribute("aria-current", "true");
      else tab.removeAttribute("aria-current");
    }
  }
  for (const tab of tabs) tab.addEventListener("click", event => {
    if (event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    history.replaceState(history.state, "", tab.hash);
    if (finder) closeMap();
    showCity(tab);
  });
  showCity(selectedCity());
  window.addEventListener("hashchange", () => {
    refresh();
    if (location.hash !== "#stations" && finder) closeMap();
    showCity(selectedCity());
    get(location.hash.slice(1))?.scrollIntoView();
  });

  const finder = get("stationFinder"), form = get("stationFilters");
  const area = get("stationArea"), day = get("stationDate"), time = get("stationTime"), search = get("stationSearch");
  const panel = get("stationPanel"), toggle = get("stationToggle"), more = get("stationMore");
  const batch = 8;
  let matches = [], limit = batch, points = [], map, pins, observer, request = 0;
  const stations = [...document.querySelectorAll("#stationList .station")].map(node => {
    const { area, lat, lon } = node.dataset;
    const name = node.querySelector("h3").textContent;
    const address = node.querySelector(".station-name p")?.textContent || name;
    const key = window.TrashAddress?.key("新北市", area, { address, route: name }) || area + address + name;
    return {
      node, area, key, name, coords: lat && lon ? [+lat, +lon] : null,
      periods: [...node.querySelectorAll("dl > div")].map(row => ({
        row, first: +row.dataset.first, last: +row.dataset.last,
        term: row.querySelector("dt"), range: row.querySelector("dt").textContent,
        slots: [...row.querySelectorAll("dd span")].map(el => {
          const [start, end] = el.textContent.split("–");
          return { el, start, end };
        })
      }))
    };
  });
  function showMore() {
    matches.forEach((site, i) => { site.node.hidden = i >= limit; });
    more.hidden = matches.length <= limit;
    if (!more.hidden) more.textContent = "再看 " + Math.min(batch, matches.length - limit) + " 處";
  }
  function filter() {
    const terms = window.TrashAddress?.terms(search.value) || search.value.trim().split(/\s+/);
    const selected = +day.value;
    matches = [];
    for (const site of stations) {
      site.node.hidden = true;
      if ((area.value && site.area !== area.value) || !terms.every(term => site.key.includes(term))) continue;
      let valid = false;
      for (const period of site.periods) {
        const dateMatches = !selected || (selected >= period.first && selected <= period.last);
        period.term.textContent = selected ? "2/" + selected : period.range;
        // Local opening windows are inclusive at the start and exclude closing time.
        for (const { el, start, end } of period.slots) {
          el.hidden = !!time.value && !(start <= time.value && time.value < end);
        }
        period.row.hidden = !dateMatches || !period.slots.some(slot => !slot.el.hidden);
        if (!period.row.hidden) valid = true;
      }
      if (valid) matches.push(site);
    }
    limit = batch;
    showMore();
    get("stationCount").textContent = matches.length + " 處定點";
    get("stationEmpty").hidden = !!matches.length;
    points = matches.filter(site => site.coords);
    if (!points.length) closeMap();
    toggle.hidden = !points.length;
    get("stationUnmapped").hidden = !!points.length || !matches.length;
    if (map) fit();
  }

  function focusPoint(group, position) {
    if (group.length > 1 && map.getZoom() < map.getMaxZoom()) {
      map.setView(position, Math.min(map.getZoom() + 2, map.getMaxZoom()), { animate: false });
      get("stationMap").focus({ preventScroll: true });
      return;
    }
    const details = document.createElement("ul");
    for (const site of group) details.append(site.node.cloneNode(true));
    for (const item of details.querySelectorAll("li")) item.hidden = false;
    window.L.popup({ maxWidth: 236, offset: [0, -18] }).setLatLng(position).setContent(details).openOn(map);
  }
  function mark() {
    pins.clearLayers();
    for (const { group, position } of TrashStreets.groups(map, points, 48, 48)) {
      const button = document.createElement("button");
      button.type = "button";
      const location = map.unproject(position);
      if (group.length > 1) {
        button.textContent = group.length + " 處";
      } else {
        button.setAttribute("aria-label", group[0].area + group[0].name + "，查看開放時間");
        button.append(group[0].node.querySelector("svg").cloneNode(true));
      }
      button.onclick = event => {
        event.stopPropagation();
        focusPoint(group, location);
      };
      window.L.marker(location, { keyboard: false, icon: window.L.divIcon({
        html: button, className: "station-pin", iconSize: [44, 44]
      }) }).addTo(pins);
    }
  }
  function fit() {
    map.closePopup();
    get("mapped").textContent = "已標出 " + points.length + " 處。圖釘依門牌、路口或附近地標標示，請依地址說明前往。" +
      (matches.length > points.length ? "其餘定點請看下方清單。" : "");
    map.fitBounds(points.map(site => site.coords), { padding: [44, 38], maxZoom: 16, animate: false });
  }
  function closeMap() {
    request++;
    observer?.disconnect();
    map?.remove();
    map = pins = null;
    panel.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    toggle.querySelector("span").textContent = "看地圖";
  }
  async function openMap() {
    const id = ++request;
    toggle.disabled = true;
    toggle.querySelector("span").textContent = "載入中";
    get("stationMapError").hidden = true;
    get("mapped").textContent = "";
    try {
      if (!window.TrashStreets) {
        await new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = finder.dataset.streets;
          script.onload = resolve;
          script.onerror = reject;
          document.head.append(script);
        });
      }
      const library = await TrashStreets.load();
      if (id !== request || !points.length || finder.hidden) return;
      panel.hidden = false;
      get("stationMap").hidden = false;
      map = library.map(get("stationMap"), {
        zoomControl: false, scrollWheelZoom: false, zoomAnimation: false, fadeAnimation: false,
        minZoom: 8, maxZoom: 19
      });
      const current = map;
      library.control.zoom({ zoomInTitle: "放大地圖", zoomOutTitle: "縮小地圖" }).addTo(map);
      TrashStreets.add(map, failed => { if (map === current) get("stationMapError").hidden = !failed; });
      pins = library.layerGroup().addTo(map);
      map.on("moveend", mark);
      observer = new ResizeObserver(() => {
        if (map !== current) return;
        map.invalidateSize({ animate: false });
        fit();
      });
      observer.observe(get("stationMap"));
      fit();
      toggle.setAttribute("aria-expanded", "true");
      toggle.querySelector("span").textContent = "收起地圖";
      panel.scrollIntoView({ block: "nearest" });
    } catch {
      if (id !== request) return;
      closeMap();
      get("stationMap").hidden = true;
      get("stationMapError").hidden = false;
      panel.hidden = false;
      toggle.querySelector("span").textContent = "重試地圖";
    } finally {
      toggle.disabled = false;
    }
  }

  let previous;
  function refresh() {
    const today = dayInTaiwan();
    if (today === previous) return;
    const archived = today > "2027-02-11";
    get("archiveNote").hidden = !archived;
    const current = today.startsWith("2027-02-") && +today.slice(-2);
    for (const row of document.querySelectorAll(".schedule li")) {
      if (current && +row.dataset.first <= current && current <= +row.dataset.last) row.setAttribute("aria-current", "date");
      else row.removeAttribute("aria-current");
    }
    const finished = today > "2027-02-09";
    get("stationArchive").hidden = !finished;
    get("new-taipei").querySelector(".city-note").hidden = finished;
    if (finder) {
      if (finished) closeMap();
      finder.hidden = finished;
      if (stationDate(today) && (!previous || (!stationDate(previous) && !day.value) ||
          day.value === String(+previous.slice(-2)))) day.value = String(current);
      if (!finished) filter();
    }
    previous = today;
  }
  if (finder) {
    form.hidden = false;
    form.addEventListener("input", filter);
    form.addEventListener("submit", event => { event.preventDefault(); filter(); });
    form.addEventListener("reset", () => setTimeout(filter, 0));
    toggle.onclick = () => map ? closeMap() : openMap();
    more.onclick = () => {
      const next = matches[limit]?.node;
      limit += batch;
      showMore();
      if (next) {
        next.tabIndex = -1;
        next.focus({ preventScroll: true });
        next.scrollIntoView({ block: "nearest" });
      }
    };
  }
  refresh();
  setInterval(refresh, 30000);
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("pageshow", refresh);
})();

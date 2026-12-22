// Both maps use the same opt-in renderer. No location, text query or per-user key is in a tile URL.
(() => {
  if (window.TrashStreets) return;
  const root = new URL("vendor/", document.currentScript.src);
  const vectors = "https://vector.openstreetmap.org/shortbread_v1/{z}/{x}/{y}.mvt";
  const credit = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';
  let ready;
  function asset(file) {
    return new Promise((resolve, reject) => {
      const css = file.endsWith(".css");
      const el = document.createElement(css ? "link" : "script");
      if (css) { el.rel = "stylesheet"; el.href = new URL(file, root); }
      else el.src = new URL(file, root);
      el.onload = resolve;
      el.onerror = () => { el.remove(); reject(new Error("Map library unavailable")); };
      document.head.append(el);
    });
  }
  function load() {
    if (!ready) ready = Promise.all([
      window.L?.map || Promise.all([asset("leaflet/leaflet.css"), asset("leaflet/leaflet.js")]),
      window.protomapsL || asset("protomaps-leaflet/protomaps-leaflet-5.1.0.js").catch(() => null),
    ]).then(() => window.L).catch(error => { ready = null; throw error; });
    return ready;
  }

  // Draw at the coordinates of actual transit stops, parks and schools. Include the
  // illustration in label collision detection, so low zooms don't fill up with icons.
  function landmark(kind, color) {
    return {
      place(layout, geom, feature) {
        const name = feature.props.name;
        if (!name || name.length > 12) return;
        const a = geom[0][0], font = '650 12px "PingFang TC","Noto Sans TC",sans-serif';
        layout.scratch.font = font;
        const w = layout.scratch.measureText(name).width / 2 + 5;
        const draw = ctx => {
          ctx.globalAlpha = 1;
          ctx.lineCap = ctx.lineJoin = "round";
          const path = (d, fill, line, width) => {
            const p = new Path2D(d);
            if (fill) { ctx.fillStyle = fill; ctx.fill(p); }
            if (line) { ctx.strokeStyle = line; ctx.lineWidth = width; ctx.stroke(p); }
          };
          if (kind === "park") {
            path("M-7-5v-12M6-5v-9", null, "#448065", 2.6);
            path("M-15-16c0-6 3-13 8-13s8 7 8 13c0 8-16 8-16 0", "#5b9a77");
            path("M-11-18q0-4 3-6", null, "#bfdfa5", 2);
            path("M0-14a7 7 0 1 0 14 0 7 7 0 1 0-14 0", "#86b567");
          } else if (kind === "station") {
            path("M-9-8l-3 4M9-8l3 4", null, "#496985", 2);
            path("M-12-12v-10q0-5 5-5H7q5 0 5 5v10q0 5-5 5H-7q-5 0-5-5", "#49799e", "#fffcf2", 2);
            path("M-8-23h7v7h-7zM1-23h7v7H1zM-8-13h3v3h-3zM5-13h3v3H5z", "#fff8da");
          } else if (kind === "shop") {
            path("M-14-4v-17h28v17z", "#ffedcf", "#b58460", 1);
            path("M-10-15h6v11h-6zM0-15h10v8H0z", "#77a694");
            path("M-13-25h26l4 9q-2 4-6 0-3 4-6 0-3 4-5 0-3 4-6 0-3 4-6 0-3 4-5 0z", "#cd7950");
            path("M-9-25h4l-1 9q-3 4-6 0zM0-25h4l1 9q-3 4-5 0zM9-25h4l4 9q-2 4-6 0z", "#ffe8b8");
          } else {
            path("M-15-4v-15h30v15", "#ffefd3", "#b99169", 1);
            path("M-18-18l4-6h28l4 6z", "#da8658");
            path("M-11-15h4v4h-4zM-3-15h6v11h-6zM7-15h4v4H7z", "#698e84");
            path("M-4-19v-7l4-3 4 3v7", "#fff2ce", "#b99169", 1);
          }
          ctx.font = font;
          ctx.textAlign = "center";
          ctx.lineWidth = 3;
          ctx.strokeStyle = "#fffef6";
          ctx.strokeText(name, 0, 9);
          ctx.fillStyle = color;
          ctx.fillText(name, 0, 9);
        };
        return [{ anchor: a, deduplicationKey: kind + name, deduplicationDistance: 190, bboxes: [
          { minX: a.x - w, minY: a.y - 3, maxX: a.x + w, maxY: a.y + 13 },
          { minX: a.x - 18, minY: a.y - 30, maxX: a.x + 18, maxY: a.y - 3 }
        ], draw }];
      }
    };
  }

  function streetStyle(P) {
    const kind = (...keys) => (_, f) => keys.includes(f.props.kind);
    const major = kind("trunk", "motorway", "primary", "secondary", "tertiary");
    const local = kind("residential", "unclassified", "living_street", "pedestrian", "busway");
    const park = kind("garden", "park", "playground", "recreation_ground");
    const grass = kind("forest", "wood", "grass", "grassland", "meadow", "scrub", "orchard", "allotments", "pitch");
    const school = kind("school", "university", "college", "kindergarten");
    const area = (dataLayer, fill, filter, minzoom) =>
      ({ dataLayer, filter, minzoom, symbolizer: new P.PolygonSymbolizer({ fill }) });
    const line = (dataLayer, filter, color, width, minzoom) =>
      ({ dataLayer, filter, minzoom, symbolizer: new P.LineSymbolizer({ color, width, lineCap: "round", lineJoin: "round" }) });
    const size = (z, width) => Math.max(1, width * 2 ** ((z - 17) * .55));
    // A seamless orchard motif, clipped by the actual green-space polygons.
    const grove = document.createElement("canvas");
    grove.width = grove.height = 128;
    const c = grove.getContext("2d");
    for (const [x, y, scale] of [[15, 28, .9], [31, 35, .75], [90, 87, 1]]) {
      c.setTransform(scale, 0, 0, scale, x, y);
      c.fillStyle = "#709469";
      c.fillRect(-1, -8, 2, 8);
      c.fillStyle = scale === .75 ? "#95bb79" : "#7daf83";
      c.beginPath();
      c.ellipse(0, -12, 7, 9, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#b4d69e";
      c.beginPath();
      c.ellipse(-2, -15, 1.6, 2.6, .5, 0, Math.PI * 2);
      c.fill();
    }
    const paintRules = [
      area("land", "#d6e7c7", grass), area("sites", "#c0deb2", park),
      area("land", "#c0deb2", park), area("sites", "#f4e3cc", school),
      { dataLayer: "land", filter: park, minzoom: 15, symbolizer: new P.PolygonSymbolizer({ pattern: grove }) },
      area("sites", "#e2edcd", grass), area("sites", "#f7dfd6", kind("hospital")),
      area("ocean", "#aad7de"), area("water_polygons", "#aad7de"),
      line("water_lines", null, "#aad7de", z => size(z, 3)),
      area("buildings", "#e2ddcd", null, 15),
      line("streets", kind("rail", "light_rail"), "#b5b3a5", z => size(z, 3)),
      line("streets", kind("footway", "steps", "cycleway", "path", "track"), "#faf9ed", z => size(z, 2), 16),
      line("streets", kind("service"), "#fffdf5", z => size(z, 4), 15),
      line("streets", local, "#dedccb", z => size(z, 8), 14),
      line("streets", major, "#d0cdb9", z => size(z, 14) + 1.8),
      area("street_polygons", "#fffdf8"),
      line("streets", local, "#fffdf8", z => size(z, 6.6), 14),
      line("streets", major, "#fffcf2", z => size(z, 14)),
      line("streets", kind("trunk", "motorway"), "#f8e0a8", z => size(z, 10))
    ];
    const label = (fontSize, fill) => ({
      fontFamily: '"PingFang TC","Noto Sans TC",sans-serif', fontSize, fontWeight: 600,
      fill, stroke: "#fffef6", width: 2, position: P.LineLabelPlacement.Center, repeatDistance: 225
    });
    const labelRules = [
      { dataLayer: "place_labels", maxzoom: 14,
        filter: (z, f) => ["city", "town", "suburb"].includes(f.props.kind) ||
          (z >= 13 && ["village", "quarter", "neighbourhood"].includes(f.props.kind)),
        symbolizer: new P.Padding(14, new P.CenteredTextSymbolizer(label(14, "#426253"))) },
      { dataLayer: "public_transport", minzoom: 14, filter: kind("station"),
        symbolizer: landmark("station", "#355f88") },
      { dataLayer: "street_labels", minzoom: 13, filter: major,
        symbolizer: new P.LineLabelSymbolizer(label(13, "#655e50")) },
      { dataLayer: "pois", minzoom: 15, filter: (_, f) => f.props.leisure === "park",
        symbolizer: landmark("park", "#366747") },
      { dataLayer: "pois", minzoom: 16, filter: (_, f) => ["school", "college", "library"].includes(f.props.amenity),
        symbolizer: landmark("school", "#895832") },
      { dataLayer: "street_labels", minzoom: 16, filter: local,
        symbolizer: new P.LineLabelSymbolizer(label(11.5, "#706e60")) },
      { dataLayer: "water_polygons_labels", minzoom: 12,
        symbolizer: new P.CenteredTextSymbolizer(label(12, "#497a8b")) },
      { dataLayer: "pois", minzoom: 16, filter: (z, f) => ["supermarket", "bakery"].includes(f.props.shop)
          || (z >= 17 && f.props.shop === "convenience"),
        symbolizer: new P.Padding(8, landmark("shop", "#7a5737")) }
    ];
    return { paintRules, labelRules };
  }

  function add(map, setError) {
    map.attributionControl.setPrefix(false);
    const options = { attribution: credit, updateWhenIdle: true, noWrap: true, maxZoom: 19 };
    let layer, disposed = false, fallback = false;
    map.once("unload", () => { disposed = true; });
    function raster() {
      if (disposed || fallback) return;
      fallback = true;
      if (layer && map.hasLayer(layer)) map.removeLayer(layer);
      layer = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { ...options, referrerPolicy: "origin" });
      layer.on("tileerror", ({ tile }) => { tile.classList.add("map-tile-error"); setError(true); });
      layer.on("load", () => setError(!!map.getContainer().querySelector(".map-tile-error")));
      layer.addTo(map);
    }
    const P = window.protomapsL;
    if (!P) raster();
    else {
      try {
        layer = P.leafletLayer({ ...options, ...streetStyle(P), lang: "zh-Hant", url: vectors,
          backgroundColor: "#f1eee2", maxDataZoom: 14, devicePixelRatio: Math.min(2, window.devicePixelRatio || 1) });
        // Protomaps 5.1 absorbs source failures before Leaflet receives tileerror.
        // Observe the source once, not the many canvas tiles sharing an overzoomed tile.
        const source = layer.views.get("").tileCache.source;
        const read = source.get.bind(source);
        source.get = async (coords, size) => {
          const timeout = setTimeout(raster, 12000);
          try {
            const tile = await read(coords, size);
            if (!tile.size) raster();
            return tile;
          } catch (error) {
            // Do not cache a failed zoom as a successful empty tile.
            if (error.name !== "AbortError") raster();
            throw error;
          } finally {
            clearTimeout(timeout);
          }
        };
        layer.addTo(map);
      } catch { raster(); }
    }
    return () => { setError(false); layer.redraw(); };
  }
  // Bin in world pixels so panning doesn't reshuffle every stop. Merge labels
  // straddling adjacent cells before allocating Leaflet markers or DOM buttons.
  function groups(map, points, width = 74, height = 55, place) {
    const bounds = map.getBounds(), cells = new Map(), visible = [];
    for (const point of points) {
      if (!bounds.contains(point.coords)) continue;
      const projected = map.project(point.coords);
      const pos = place ? place(projected) : projected;
      const key = Math.floor(pos.x / width) + ":" + Math.floor(pos.y / height);
      let cell = cells.get(key);
      if (!cell) {
        cell = { position: L.point(0, 0), group: [] };
        cells.set(key, cell);
      }
      cell.position = cell.position.add(pos);
      cell.group.push(point);
    }
    for (const cell of cells.values()) {
      cell.position = cell.position.divideBy(cell.group.length);
      for (let i = 0; i < visible.length;) {
        const other = visible[i];
        if (Math.abs(cell.position.x - other.position.x) >= width ||
            Math.abs(cell.position.y - other.position.y) >= height) {
          i++;
          continue;
        }
        visible.splice(i, 1);
        cell.position = cell.position.multiplyBy(cell.group.length).add(other.position.multiplyBy(other.group.length))
          .divideBy(cell.group.length + other.group.length);
        cell.group.push(...other.group);
        i = 0;
      }
      visible.push(cell);
    }
    return visible;
  }
  window.TrashStreets = { load, add, groups };
})();

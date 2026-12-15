// Pure normalization of municipal schedule feeds, shared by the browser and Node.
globalThis.MunicipalFeed = (() => {
  const urls = Object.freeze({
    tainan: "https://soa.tainan.gov.tw/Api/Service/Get/84df8cd6-8741-41ed-919c-5105a28ecd6d",
    taichung: "https://newdatacenter.taichung.gov.tw/api/v1/no-auth/resource.download?rid=3275290e-2375-437e-b7b1-998a4b4907b8",
  });
  const UNKNOWN = "???????";
  const WEEKDAYS = "日一二三四五六";
  const CAUTION = /暫停|停收|停駛|不收|隔週/;
  const TOTAL_MINIMUM = { tainan: 13500, taichung: 35000 };
  const STOP_ORDER = [1, 0, 2, 8, 9, 10, 3, 4, 5, 6, 7];

  // Dec. 2026 verified snapshot counts: total, garbage, recycling per district.
  // A substantial district or service loss invalidates the whole feed, even when the
  // citywide count still passes. Small route changes should fit the 70% floors.
  const BASELINE = {
    tainan: {
      七股區: [66, 66, 66], 下營區: [143, 143, 143], 中西區: [986, 986, 938],
      仁德區: [778, 778, 748], 佳里區: [313, 313, 313], 六甲區: [156, 156, 156],
      北區: [1175, 1175, 1094], 北門區: [56, 56, 56], 南化區: [28, 28, 28],
      南區: [662, 662, 662], 善化區: [228, 228, 217], 大內區: [57, 57, 57], 學甲區: [87, 87, 87],
      安南區: [1608, 1608, 1576], 安定區: [640, 640, 133], 安平區: [692, 691, 665],
      官田區: [107, 107, 107], 將軍區: [156, 156, 156], 山上區: [40, 40, 40],
      左鎮區: [41, 41, 41], 後壁區: [36, 36, 36], 新化區: [357, 357, 296],
      新市區: [367, 367, 367], 新營區: [537, 537, 537], 東區: [1024, 1024, 999],
      東山區: [160, 160, 160], 柳營區: [515, 515, 502], 楠西區: [44, 44, 44],
      歸仁區: [298, 298, 298], 永康區: [1785, 1785, 1760], 玉井區: [46, 46, 46],
      白河區: [126, 126, 65], 西港區: [270, 270, 270], 關廟區: [179, 179, 179],
      鹽水區: [154, 154, 154], 麻豆區: [273, 273, 159],
    },
    taichung: {
      中區: [496, 363, 311], 北區: [1311, 1306, 1281], 北屯區: [4722, 2526, 4463],
      南區: [2530, 1308, 2445], 南屯區: [910, 472, 910], 后里區: [1084, 771, 990],
      和平區: [83, 83, 83], 外埔區: [1055, 708, 820], 大安區: [365, 298, 246],
      大甲區: [814, 588, 738], 大肚區: [413, 240, 355], 大里區: [3062, 3062, 3062],
      大雅區: [224, 223, 220], 太平區: [3401, 2489, 2814], 新社區: [502, 391, 261],
      東勢區: [461, 413, 251], 東區: [2466, 1299, 2461], 梧棲區: [479, 479, 305],
      沙鹿區: [2555, 1736, 2039], 清水區: [1223, 1221, 1008], 潭子區: [938, 577, 741],
      烏日區: [1017, 658, 1000], 石岡區: [22, 22, 22], 神岡區: [613, 606, 606],
      西區: [1577, 802, 1574], 西屯區: [4118, 2202, 3959], 豐原區: [353, 322, 337],
      霧峰區: [959, 484, 929], 龍井區: [502, 502, 460],
    },
  };
  const TAICHUNG_BASE_FIELDS = ["area", "village", "car_licence", "caption", "task_type"];
  const TAICHUNG_TIME_FIELDS = ["g", "r"].flatMap(kind => Array.from({ length: 7 }, (_, i) =>
    ["s", "e"].map(edge => `${kind}_d${i + 1}_time_${edge}`)).flat());
  const TAICHUNG_FIELDS = [...TAICHUNG_BASE_FIELDS, ...TAICHUNG_TIME_FIELDS];

  function field(row, key) {
    const value = row?.[key];
    if (typeof value !== "string") throw new TypeError(`Invalid schedule field ${key}`);
    return value.trim();
  }

  function clock(value) {
    const match = /^([01]?\d|2[0-4]):([0-5]\d)$/.exec(value);
    if (!match) throw new RangeError(`Invalid schedule time ${value}`);
    return `${match[1].padStart(2, "0")}:${match[2]}`;
  }

  function flagsFor(value) {
    if (value === "無清運") return "0000000";
    const days = value.split("、");
    if (!days.every(day => day.length === 1 && WEEKDAYS.includes(day))) {
      throw new Error(`Unknown collection days ${value}`);
    }
    return [...WEEKDAYS].map(day => days.includes(day) ? "1" : "0").join("");
  }

  function coordinate(value) {
    if (typeof value === "number") return value;
    if (typeof value === "string" && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim())) {
      return Number(value);
    }
    return NaN;
  }

  function parseTainan(data) {
    if (data?.success !== true || !Array.isArray(data.data)) throw new Error("Invalid Tainan schedule feed");
    return data.data.map(row => {
      const address = field(row, "POINTNAME");
      const longitude = coordinate(row.LONGITUDE);
      const latitude = coordinate(row.LATITUDE);
      if (!(longitude >= 119.8 && longitude <= 120.8 && latitude >= 22.8 && latitude <= 23.5)) {
        throw new Error(`Coordinate outside the Tainan area for ${address}`);
      }
      if (typeof row.ROUTEID !== "string" && typeof row.ROUTEID !== "number") throw new Error("Invalid Tainan route");
      const garbage = flagsFor(field(row, "WORKDAY"));
      const recycling = flagsFor(field(row, "RECYCLEDAY"));
      const uncertain = CAUTION.test(address);
      return [address, field(row, "AREA"), clock(field(row, "TIME")), longitude, latitude,
        uncertain ? UNKNOWN : garbage, uncertain ? UNKNOWN : recycling, UNKNOWN,
        `路線 ${row.ROUTEID}`, null, field(row, "VILLAGE")];
    });
  }

  function* csvRows(text) {
    let index = 0;
    while (index < text.length) {
      const record = [];
      for (;;) {
        if (text[index] === '"') {
          let start = ++index;
          if (start === text.length) {
            record.push(null);
            break;
          }
          let value = "";
          for (;;) {
            const quote = text.indexOf('"', start);
            if (quote < 0) throw new Error("Unclosed quoted CSV field");
            value += text.slice(start, quote);
            index = quote + 1;
            if (text[index] !== '"') break;
            value += '"';
            start = ++index;
          }
          record.push(value);
        } else {
          const start = index;
          while (index < text.length && !",\r\n".includes(text[index])) {
            if (text[index] === '"') throw new Error("Unexpected quote in CSV field");
            index++;
          }
          record.push(text.slice(start, index));
        }
        const boundary = text[index++];
        if (boundary === ",") continue;
        if (boundary === "\r" && text[index] === "\n") index++;
        if (boundary !== undefined && boundary !== "\r" && boundary !== "\n") {
          throw new Error("Unexpected end of CSV field");
        }
        break;
      }
      yield record;
    }
  }

  function* taichungCSV(text) {
    const records = csvRows(text);
    const headers = records.next().value;
    if (!headers || new Set(headers).size !== headers.length ||
        !TAICHUNG_FIELDS.every(key => headers.includes(key))) throw new Error("Invalid Taichung CSV headers");
    const columns = TAICHUNG_FIELDS.map(key => [key, headers.indexOf(key)]);
    for (const cells of records) {
      if (cells.length !== headers.length) throw new Error("Incomplete Taichung CSV row");
      // The official CSV currently omits the last quote of its final empty
      // Sunday recycling departure, which is also empty in the official JSON.
      if (cells.at(-1) === null) {
        if (headers.at(-1) !== "r_d7_time_e" || cells[headers.indexOf("r_d7_time_s")] !== "") {
          throw new Error("Unclosed quoted CSV field");
        }
        cells[cells.length - 1] = "";
      }
      yield Object.fromEntries(columns.map(([key, index]) => [key, cells[index]]));
    }
  }

  function scheduleWindows(row) {
    const windows = new Map();
    // d1 is Monday and d7 is Sunday. The output starts on Sunday.
    for (const [category, kind] of ["g", "r"].entries()) {
      for (let day = 1; day <= 7; day++) {
        const start = field(row, `${kind}_d${day}_time_s`);
        const end = field(row, `${kind}_d${day}_time_e`);
        if (!start && end) throw new RangeError("Departure without an arrival");
        if (!start) continue;
        const arrival = clock(start);
        const departure = end ? clock(end) : null;
        if (departure && departure < arrival) throw new RangeError("Departure precedes arrival");
        const key = arrival + (departure || "");
        if (!windows.has(key)) windows.set(key, { arrival, departure, days: [Array(7).fill("0"), Array(7).fill("0")] });
        windows.get(key).days[category][day % 7] = "1";
      }
    }
    return windows.values();
  }

  function parseTaichung(rows) {
    const stops = [];
    let total = 0, rejected = 0;
    for (const row of rows) {
      total++;
      const task = field(row, "task_type");
      if (task === "往廠") continue;
      if (task !== "定點" && task !== "沿街") throw new Error(`Unknown Taichung service type ${task}`);
      let windows;
      try {
        windows = scheduleWindows(row);
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        rejected++;
        continue;
      }
      const address = field(row, "caption");
      const district = field(row, "area");
      const route = field(row, "car_licence");
      const village = field(row, "village");
      const uncertain = CAUTION.test(address);
      for (const { arrival, departure, days: [garbage, recycling] } of windows) {
        stops.push([address, district, arrival, null, null, uncertain ? UNKNOWN : garbage.join(""),
          uncertain ? UNKNOWN : recycling.join(""), UNKNOWN, route, departure, village]);
      }
    }
    if (rejected > Math.min(50, total * 0.005)) throw new Error("Too many Taichung stops with invalid times");
    return stops;
  }

  // The Python importer sorts strings by Unicode code point, independent of locale.
  function compareText(a, b) {
    if (a === b) return 0;
    for (let i = 0; i < a.length && i < b.length;) {
      const x = a.codePointAt(i), y = b.codePointAt(i);
      if (x !== y) return x - y;
      i += x > 0xffff ? 2 : 1;
    }
    return a.length - b.length;
  }

  function compareStops(a, b) {
    for (const key of STOP_ORDER) {
      const difference = key === 3 || key === 4 ? (a[key] ?? 0) - (b[key] ?? 0) :
        compareText(a[key] ?? "", b[key] ?? "");
      if (difference) return difference;
    }
    return 0;
  }

  function checkedStops(slug, stops) {
    const unique = new Map();
    const counts = new Map();
    const baseline = BASELINE[slug];
    for (const stop of stops) {
      const [address, district, , , , garbage, recycling] = stop;
      if (!address || !district) throw new Error("Blank stop name or district");
      if (!Object.hasOwn(baseline, district) && !(slug === "tainan" && district === "龍崎區")) {
        throw new Error(`Unknown ${slug} district ${district}`);
      }
      const key = JSON.stringify(stop);
      if (unique.has(key)) continue;
      unique.set(key, stop);
      if (!counts.has(district)) counts.set(district, [0, 0, 0]);
      const coverage = counts.get(district);
      coverage[0]++;
      if (garbage.includes("1")) coverage[1]++;
      if (recycling.includes("1")) coverage[2]++;
    }
    if (unique.size < TOTAL_MINIMUM[slug]) throw new Error(`Incomplete ${slug} schedule (${unique.size} stops)`);
    for (const [district, expected] of Object.entries(baseline)) {
      const actual = counts.get(district);
      if (!actual || expected.some((amount, i) => actual[i] < Math.ceil(amount * 7 / 10))) {
        throw new Error(`Incomplete ${slug} service coverage in ${district}`);
      }
    }
    return [...unique.values()].sort(compareStops);
  }

  function parse(slug, text) {
    if (!Object.hasOwn(urls, slug)) throw new Error(`Unknown municipal feed ${slug}`);
    if (typeof text !== "string" || !text.length || text.length > 30_000_000) {
      throw new Error("Invalid municipal schedule size");
    }
    const input = text.trimStart(); // The Taichung CSV starts with two UTF-8 BOMs.
    if (slug === "tainan") return checkedStops(slug, parseTainan(JSON.parse(input)));
    const rows = input.startsWith("[") ? JSON.parse(input) : taichungCSV(input);
    return checkedStops(slug, parseTaichung(rows));
  }

  return Object.freeze({ parse, urls });
})();

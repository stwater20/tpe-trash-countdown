(() => {
  const opener = document.getElementById("ntpcBtn");
  if (!opener) return;

  const translations = {
    zh: {
      title: "查新北市清運點", close: "關閉", district: "行政區", choose: "請選行政區",
      keyword: "路名或里名", placeholder: "例如：文化路、江翠里", loading: "正在載入新北清運資料…",
      ready: "選擇行政區後可依路名或里名查詢。", noResults: "找不到清運點，請試試更短的路名或里名。",
      count: "找到 {total} 筆班次，顯示前 {shown} 筆。", all: "找到 {total} 筆班次。",
      offline: "目前離線，無法載入新北清運資料。", error: "暫時無法載入新北清運資料。",
      retry: "重新載入", source: "開啟新北倒垃圾", schedule: "表定時間",
      live: "新北垃圾車即時位置",
      extra: "新北今天加班收運，各站時間請向清潔隊確認。",
      early: "新北除夕提前收運，最晚至傍晚 6 點。",
      closed: "新北今天停收，春節定點站另有開放時段。",
      unverified: "無法核對假日異動，暫不顯示班次時間。",
    },
    en: {
      title: "Find New Taipei pickup stops", close: "Close", district: "District", choose: "Choose a district",
      keyword: "Street or village", placeholder: "For example: 文化路 or 江翠里", loading: "Loading New Taipei pickup data…",
      ready: "Choose a district to search by street or village.", noResults: "No stops found. Try a shorter street or village name.",
      count: "Showing {shown} of {total} scheduled pickups.", all: "Scheduled pickups found: {total}.",
      offline: "You’re offline. New Taipei pickup data isn’t available.", error: "New Taipei pickup data couldn’t be loaded.",
      retry: "Try again", source: "Open the New Taipei site", schedule: "Scheduled time",
      live: "Live New Taipei garbage truck map",
      extra: "New Taipei has extra pickups today. Check the Lunar New Year schedule.",
      early: "Pickups start earlier today and finish by 6 pm. Regular times do not apply.",
      closed: "No regular pickups in New Taipei today. Holiday drop-off sites have limited hours.",
      unverified: "Pickup times are hidden until holiday changes can be checked.",
    },
    vi: {
      title: "Tìm điểm thu gom ở Tân Bắc", close: "Đóng", district: "Quận", choose: "Chọn quận",
      keyword: "Tên đường hoặc khu phố", placeholder: "Ví dụ: 文化路 hoặc 江翠里", loading: "Đang tải dữ liệu thu gom của Tân Bắc…",
      ready: "Chọn quận để tìm theo tên đường hoặc khu phố.", noResults: "Không tìm thấy điểm thu gom. Hãy thử tên ngắn hơn.",
      count: "Hiển thị {shown} trong số {total} chuyến.", all: "Tìm thấy {total} chuyến.",
      offline: "Không có kết nối mạng để tải dữ liệu thu gom của Tân Bắc.", error: "Tạm thời không tải được dữ liệu thu gom của Tân Bắc.",
      retry: "Thử lại", source: "Mở trang thu gom Tân Bắc", schedule: "Giờ theo lịch",
      live: "Vị trí xe thu gom Tân Bắc theo thời gian thực",
      extra: "Hôm nay Tân Bắc có chuyến thu gom bổ sung. Vui lòng xem lịch Tết.",
      early: "Hôm nay xe đến sớm hơn và kết thúc muộn nhất lúc 18 giờ. Không áp dụng lịch thường.",
      closed: "Hôm nay Tân Bắc tạm ngừng thu gom theo tuyến. Các điểm thu gom Tết có giờ mở cửa riêng.",
      unverified: "Tạm ẩn giờ thu gom vì chưa xác nhận được lịch ngày lễ.",
    },
    id: {
      title: "Cari titik pengangkutan di New Taipei", close: "Tutup", district: "Distrik", choose: "Pilih distrik",
      keyword: "Nama jalan atau kelurahan", placeholder: "Contoh: 文化路 atau 江翠里", loading: "Memuat data pengangkutan New Taipei…",
      ready: "Pilih distrik untuk mencari berdasarkan jalan atau kelurahan.", noResults: "Titik pengangkutan tidak ditemukan. Coba nama yang lebih pendek.",
      count: "Menampilkan {shown} dari {total} jadwal.", all: "Ditemukan {total} jadwal pengangkutan.",
      offline: "Anda sedang offline. Data pengangkutan New Taipei tidak dapat dimuat.", error: "Data pengangkutan New Taipei tidak dapat dimuat saat ini.",
      retry: "Coba lagi", source: "Buka situs New Taipei", schedule: "Waktu terjadwal",
      live: "Lokasi terkini truk sampah New Taipei",
      extra: "Ada pengangkutan tambahan di New Taipei hari ini. Periksa jadwal Imlek.",
      early: "Pengangkutan hari ini dimulai lebih awal dan selesai paling lambat pukul 18.00.",
      closed: "Pengangkutan rutin di New Taipei libur hari ini. Tempat penampungan Imlek buka pada jam tertentu.",
      unverified: "Jam pengangkutan disembunyikan sementara karena jadwal libur belum dapat diperiksa.",
    },
  };
  const copy = translations[LANG] || translations.zh;

  const site = `${NTPC_SITE}/?utm_source=tpe-trash&utm_medium=referral&utm_campaign=search`;
  const liveMap = "https://crd-rubbish.epd.ntpc.gov.tw/dispPageBox/Ntpcepd/NtpMP.aspx?ddsPageID=MAP";
  const dialog = document.createElement("dialog");
  if (typeof dialog.showModal !== "function") {
    opener.addEventListener("click", () => location.assign(site));
    return;
  }

  const number = new Intl.NumberFormat(document.documentElement.lang);
  const countText = (key, total, shown) => copy[key].replace("{total}", number.format(total)).replace("{shown}", number.format(shown));
  let cities = [];
  let activeStops = null;
  let request = 0;
  let loadIndex;
  const districtRequests = new Map();
  const limit = 24;

  dialog.id = "ntpcDialog";
  dialog.setAttribute("aria-labelledby", "ntpcTitle");
  opener.setAttribute("aria-haspopup", "dialog");
  dialog.innerHTML = `
    <div class="ntpc-panel">
      <div class="ntpc-title"><h2 id="ntpcTitle">${copy.title}</h2><button type="button" id="ntpcClose" class="ntpc-close" aria-label="${copy.close}">×</button></div>
      <a id="ntpcLive" class="ntpc-live" href="${liveMap}" target="_blank" rel="noopener noreferrer">${copy.live}</a>
      <div class="ntpc-fields">
        <label>${copy.district}<select id="ntpcDistrict" disabled></select></label>
        <label>${copy.keyword}<input type="search" id="ntpcQuery" placeholder="${copy.placeholder}" disabled></label>
      </div>
      <p id="ntpcStatus" class="ntpc-status" role="status"></p>
      <p id="ntpcHoliday" class="ntpc-status" hidden></p>
      <ul id="ntpcResults" class="ntpc-results"></ul>
      <div class="ntpc-footer"><button type="button" id="ntpcRetry" hidden>${copy.retry}</button><a id="ntpcSource" href="${site}">${copy.source}</a></div>
    </div>`;
  document.body.append(dialog);

  const district = dialog.querySelector("#ntpcDistrict");
  const query = dialog.querySelector("#ntpcQuery");
  const status = dialog.querySelector("#ntpcStatus");
  const results = dialog.querySelector("#ntpcResults");
  const retry = dialog.querySelector("#ntpcRetry");
  const holiday = dialog.querySelector("#ntpcHoliday");
  let holidayTimer;
  function checkHoliday() {
    if (!dialog.open) return;
    const mode = window.Spring2027?.special("new-taipei", new Date(Date.now() + 8 * 3600000));
    const note = window.Spring2027 ? copy[mode] || "" : copy.unverified;
    if (holiday.textContent === note) return;
    holiday.textContent = note;
    holiday.hidden = !note;
    results.querySelectorAll(".ntpc-time").forEach(el => { el.hidden = !!note; });
  }

  function queryCity() {
    const text = normalize(query.value);
    return cities.find(city => text.includes(normalize(city.name)));
  }

  function resultLink(city, stop) {
    const [address, village, time,,,,,, route] = stop;
    const li = document.createElement("li");
    const link = document.createElement("a");
    link.href = site + "#" + encodeURIComponent(`${city}~${village}~${address}|${time}|${route}`);
    const description = document.createElement("span");
    const name = document.createTextNode(address);
    const meta = document.createElement("small");
    meta.textContent = [village, route].filter(Boolean).join(" · ");
    description.append(name, meta);
    const scheduled = document.createElement("span");
    scheduled.className = "ntpc-time";
    scheduled.hidden = !holiday.hidden;
    const label = document.createElement("span");
    label.className = "ntpc-sr";
    label.textContent = `${copy.schedule} `;
    scheduled.append(label, time);
    link.append(description, scheduled);
    li.append(link);
    return li;
  }

  function render() {
    if (!activeStops) return;
    const words = TrashAddress.terms(query.value.replace(/^新北市/, ""));
    const matches = activeStops.filter(({ search }) => words.every(word => search.includes(word)));
    const shown = matches.slice(0, limit);
    results.replaceChildren(...shown.map(({ stop }) => resultLink(district.value, stop)));
    results.scrollTop = 0;
    status.textContent = matches.length
      ? countText(matches.length > limit ? "count" : "all", matches.length, shown.length)
      : copy.noResults;
  }

  function fetchDistrict(city) {
    if (!districtRequests.has(city)) {
      const pending = fetchJSON(`${NTPC_SITE}/data/${encodeURIComponent(city)}.json`).then(data => {
        if (!Array.isArray(data?.stops)) throw new Error("Invalid New Taipei pickup data");
        return data.stops.filter(stop => Array.isArray(stop) && [0, 1, 2, 8].every(i => typeof stop[i] === "string"))
          .map(stop => ({ stop, search: TrashAddress.forStop("新北市", city, stop) }));
      }).catch(error => {
        districtRequests.delete(city);
        throw error;
      });
      districtRequests.set(city, pending);
    }
    return districtRequests.get(city);
  }

  function showError() {
    status.textContent = navigator.onLine ? copy.error : copy.offline;
    retry.hidden = false;
  }

  async function chooseDistrict() {
    const version = ++request;
    const city = district.value;
    activeStops = null;
    retry.hidden = true;
    results.replaceChildren();
    status.textContent = city ? copy.loading : copy.ready;
    if (!city) return;

    try {
      if (!navigator.onLine && !districtRequests.has(city)) throw new Error("Offline");
      const entries = await fetchDistrict(city);
      if (version !== request || !dialog.open) return;
      activeStops = entries;
      render();
    } catch {
      if (version === request && dialog.open) showError();
    }
  }

  async function prepare() {
    const version = ++request;
    retry.hidden = true;
    status.textContent = copy.loading;
    const previousCity = district.value;
    try {
      if (!navigator.onLine && !loadIndex) throw new Error("Offline");
      loadIndex ??= fetchJSON(`${NTPC_SITE}/data/index.json`).then(index => {
        if (!Array.isArray(index?.cities) || !index.cities.length) throw new Error("Invalid New Taipei district list");
        return index.cities.filter(city => typeof city?.name === "string" && city.name.endsWith("區"));
      }).catch(error => {
        loadIndex = undefined;
        throw error;
      });
      const available = await loadIndex;
      if (version !== request || !dialog.open) return;
      cities = available;
      district.replaceChildren(new Option(copy.choose, ""), ...cities.map(city => new Option(city.name, city.name)));
      district.value = queryCity()?.name || previousCity;
      district.disabled = false;
      query.disabled = false;
      void chooseDistrict();
    } catch {
      if (version === request && dialog.open) showError();
    }
  }

  opener.addEventListener("click", () => {
    if (dialog.open) return;
    query.value = document.getElementById("q")?.value.trim() || "";
    dialog.showModal();
    checkHoliday();
    clearInterval(holidayTimer);
    holidayTimer = setInterval(checkHoliday, 60000);
    void prepare();
  });
  document.addEventListener("visibilitychange", checkHoliday);
  window.addEventListener("pageshow", checkHoliday);
  dialog.querySelector("#ntpcClose").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    clearInterval(holidayTimer);
    request++;
    activeStops = null;
    results.replaceChildren();
    opener.focus({ preventScroll: true });
  });
  district.addEventListener("change", chooseDistrict);
  query.addEventListener("input", () => {
    const city = queryCity();
    if (city && city.name !== district.value) {
      district.value = city.name;
      void chooseDistrict();
    } else {
      render();
    }
  });
  retry.addEventListener("click", () => cities.length ? chooseDistrict() : prepare());
})();

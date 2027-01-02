// 2027 年春節。這裡的 Date 和班表一樣，以 UTC 欄位表示台灣當地日期。
// 只有市府確認的異動會排除例行時刻。市府公布加班但未提供逐站時刻時，不推算到站時間。
window.Spring2027 = (() => {
  const dayMs = 86400000;
  const start = Date.UTC(2027, 0, 2), end = Date.UTC(2027, 1, 11);
  const notices = {
    // https://www.gov.taipei/News_Content.aspx?n=D0042A87C2F0270A&s=08DEF80AEA1B5B6D&sms=78D644F2755ACCAA
    "": {
      3: ["extra", "加班收運，垃圾、廚餘及各類回收物都收。"],
      4: ["extra", "小年夜加班收運，垃圾、廚餘及各類回收物都收。"],
      5: ["extra", "除夕中午起零星加收，夜間正常收運，各類回收物都收。"],
      6: ["closed", "初一至初三停收，2/9 初四恢復收運。"],
      7: ["closed", "初二停收，2/9 初四恢復收運。"],
      8: ["closed", "初三停收，2/9 初四恢復收運。"],
      9: [null, "初四正常收運，2/10 初五逢週三停收。"],
      10: ["closed", "初五逢週三停收，2/11 初六恢復收運。"],
      11: [null, "初六正常收運，大型廢棄物恢復清運。"]
    },
    // https://crd-rubbish.epd.ntpc.gov.tw/dispPageBox/Ntpcepd/NtpCp.aspx?dbid=5111179310&ddsPageID=NTPEPD
    "new-taipei": {
      3: ["extra", "週三加班收運，各站時間請向清潔隊確認。"],
      4: [null, "小年夜正常收運，2/5 除夕提前至上午開始。"],
      5: ["early", "除夕上午起提前收運，最晚至傍晚 6 點。晚上可查定點。"],
      6: ["closed", "初一至初三暫停沿線收運，可改去春節定點。"],
      7: ["closed", "初二暫停沿線收運，可改去春節定點。"],
      8: ["closed", "初三暫停沿線收運，2/9 初四恢復。"],
      9: [null, "初四恢復正常收運。"]
    },
    // https://cleaner.epb.taichung.gov.tw/schedule.aspx
    taichung: {
      6: ["fixed", "初一停止沿街收運，改採假日定時定點。"],
      8: ["fixed", "初三停止沿街收運，改採假日定時定點。"]
    }
  };
  const labels = { extra: "春節加班收運", early: "除夕提前收運", closed: "春節停收", fixed: "春節改定時定點" };
  const byCity = new Map();
  for (const [slug, dates] of Object.entries(notices)) {
    byCity.set(slug, new Map(Object.entries(dates).map(([d, value]) => [Date.UTC(2027, 1, +d), value])));
  }
  const record = (slug, date) => byCity.get(slug)?.get(Math.floor(+date / dayMs) * dayMs);
  const special = (slug, date) => record(slug, date)?.[0] || undefined;
  const note = (slug, date) => record(slug, date)?.[1];
  const exception = (slug, date) => labels[special(slug, date)];
  const days = slug => [...(byCity.get(slug) || [])].filter(([, [type]]) => type).map(([date]) => date);
  const active = date => date >= start && date < end;
  const language = document.documentElement.lang.slice(0, 2);
  const words = {
    en: ["Extra collections", "No collection", "See Lunar New Year hours (Chinese)", "Holiday hours vary. The countdown skips days without confirmed stop times.", "Weekly Google Calendar reminders and previously saved events need manual changes."],
    vi: ["Thu gom bổ sung", "Ngừng thu gom", "Lịch Tết (tiếng Trung)", "Giờ thu gom thay đổi dịp Tết. Đồng hồ bỏ qua ngày chưa xác nhận giờ tại điểm.", "Hãy tự chỉnh lịch Google hằng tuần và các sự kiện đã lưu."],
    id: ["Pengangkutan tambahan", "Tidak ada pengangkutan", "Jadwal Imlek (Mandarin)", "Jadwal Imlek berubah. Hitung mundur melewati hari tanpa jam angkut yang pasti.", "Sesuaikan sendiri pengingat mingguan Google Kalender dan acara yang sudah disimpan."]
  }[language];
  const headline = (slug, date) => {
    const type = special(slug, date);
    return type && words ? words[Number(type === "closed")] : labels[type];
  };
  const guide = words?.[2] || "查春節收運時間";
  const calendar = words?.[4] || "新下載的日曆檔會跳過春節異動日。Google 日曆每週提醒和先前匯入的行程請手動調整。";
  const affected = (slug, date) => {
    const type = special(slug, date);
    if (!type) return "";
    if (words) return words[3];
    const next = type === "early" || type === "extra" ? "各站時刻未公布，倒數跳過異動班次。" : "";
    return note(slug, date) + next;
  };
  function upcoming(slug, now, next) {
    if (!next || !active(now) || +next - now < 0) return "";
    const changed = days(slug).some(day => day > +now && day <= +next);
    return changed ? words?.[3] || "春節期間班次有異動，倒數只顯示時間已確認的例行班次。" : "";
  }
  function refresh() {
    const today = new Date(Date.now() + 8 * 3600000);
    const show = active(today);
    document.documentElement.classList.toggle("spring-season", show);
    const link = document.querySelector(".spring-link");
    if (!link) return;
    const slug = document.querySelector("main")?.dataset.region || "";
    link.hidden = !show;
    const text = link.querySelector("span");
    if (!show || !text) return;
    text.dataset.default ||= text.textContent;
    const day = document.getElementById("q") && note(slug, today);
    text.textContent = (words ? (day ? words[3] : "") : day) || text.dataset.default;
    if (day) link.setAttribute("aria-label", text.textContent + " " + guide);
    else link.removeAttribute("aria-label");
    if (slug === "new-taipei") link.hash = special(slug, today) === "closed" ? "stations" : "new-taipei";
  }
  let timer;
  function schedule() {
    clearTimeout(timer);
    refresh();
    const now = Date.now() + 8 * 3600000;
    if (now < end) timer = setTimeout(schedule, dayMs - now % dayMs + 10);
  }
  schedule();
  window.addEventListener("pageshow", schedule);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) schedule(); });
  return { exception, days, note, special, headline, active, affected, upcoming, guide, calendar, refresh };
})();

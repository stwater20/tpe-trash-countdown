// City searches and district timetables must accept the same pasted address.
window.TrashAddress = (() => {
  const digits = { "〇":0, "零":0, "一":1, "二":2, "兩":2, "三":3, "四":4, "五":5, "六":6, "七":7, "八":8, "九":9 };
  const units = { "千":1000, "百":100, "十":10 };
  function cnToNumber(text) {
    if (!/[十百千]/.test(text)) return [...text].map(ch => digits[ch]).join("");
    let total = 0, current = 0;
    for (const ch of text) {
      if (units[ch]) { total += (current || 1) * units[ch]; current = 0; }
      else current = digits[ch];
    }
    return String(total + current);
  }
  const normalize = text => String(text).normalize("NFKC").toLowerCase()
    // 來源可能把道路編號與門牌以空白隔開，例如「苗9 36號」。
    .replace(/臺/g, "台").replace(/(\d)\s+(?=\d)/g, "$1|").replace(/\s+/g, "")
    .replace(/[〇零一二兩三四五六七八九十百千]+(?=[段巷弄號樓鄰])/g, cnToNumber);

  // 「10號」不能命中「110號」。沒加單位的純數字仍可搜尋門牌或路線的一部分。
  const markNumbers = text => text.replace(/\d+/g, "|$&");
  const terms = text => text.split(/\s+/).filter(Boolean).map(normalize)
    .map(word => /^\d+$/.test(word) ? word : markNumbers(word));

  function key(city, district, { address, village, route }) {
    const county = normalize(city), area = normalize(district);
    const prefix = county === area ? area : county + area;
    const location = normalize(address);
    // 有些縣市只提供路名門牌，有些已包含縣市、行政區，或在全市共用一個區名。
    const street = location.startsWith(prefix) ? location.slice(prefix.length)
      : location.startsWith(area) ? location.slice(area.length) : location;
    const withVillage = village ? "|" + prefix + normalize(village) + street : "";
    return markNumbers(prefix + street + withVillage + "|" + normalize(route));
  }
  const forStop = (city, district, stop) => key(city, district, {
    address: stop[0], village: stop[1], route: stop[8]
  });
  return { normalize, terms, key, forStop };
})();

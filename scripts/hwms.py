"""Read the Ministry of Environment's public, paginated pickup timetables."""
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from html import unescape
import re
import subprocess
import threading
import time

BASE = "https://hwms.moenv.gov.tw/dispPageBox/route/routeCP.aspx?ddsPageID="
INDEX = BASE + "ROUTE"
CITY = {
    "keelung": "基隆市",
    "kaohsiung": "高雄市", "taoyuan": "桃園市", "hsinchu-county": "新竹縣",
    "miaoli": "苗栗縣", "changhua": "彰化縣", "nantou": "南投縣", "yunlin": "雲林縣",
    "chiayi-county": "嘉義縣", "chiayi-city": "嘉義市", "pingtung": "屏東縣",
    "taitung": "臺東縣", "hualien": "花蓮縣", "penghu": "澎湖縣", "kinmen": "金門縣",
    "lienchiang": "連江縣",
}
TW = timezone(timedelta(hours=8))
_gate = threading.Lock()


def download(url, cache):
    if cache.is_file():
        return cache.read_text("utf-8")
    for attempt in range(3):
        with _gate:
            time.sleep(.32)
        response = subprocess.run(["curl", "-fsS", "--compressed", "--max-time", "25", url], capture_output=True)
        if response.returncode == 0 and b"<tbody" in response.stdout:
            text = response.stdout.decode("utf-8-sig")
            cache.write_text(text, "utf-8")
            return text
        if b"429" in response.stderr:
            time.sleep(60)
        time.sleep(2 ** attempt)
    raise ValueError("無法取得 " + url)


def rows(page):
    for row in re.findall(r"<tr\b.*?</tr>", page, re.S):
        cells = [unescape(re.sub(r"<[^>]+>", "", c)).strip()
                 for c in re.findall(r"<td\b[^>]*>(.*?)</td>", row, re.S)]
        if cells:
            yield cells, row


def last_page(page, key):
    links = re.findall(re.escape(key) + r"&p=(\d+)", unescape(page))
    last = max(map(int, links), default=1)
    if not 1 <= last <= 100:
        raise ValueError("頁碼異常")
    return last


def catalog(cache):
    routes, ids, stamp = defaultdict(list), set(), None
    page = download(INDEX, cache / "index-1.html")
    last = last_page(page, "ddsPageID=ROUTE")
    for number in range(1, last + 1):
        if number != 1:
            page = download(f"{INDEX}&p={number}", cache / f"index-{number}.html")
        y, m, d = map(int, re.search(r"資料更新日期：(\d+)年(\d+)月(\d+)日", page).groups())
        current = date(y + 1911, m, d)
        if stamp and current != stamp:
            raise ValueError("清單分頁更新日期不一致")
        stamp = current
        items = list(rows(page))
        if not items or (number < last and len(items) != 100):
            raise ValueError(f"清單缺頁 {number}")
        for (county, district, method, code, label), row in items:
            dbid = re.search(r"LINEINFO&dbid=(\d+)", unescape(row))[1]
            if not code or not county or dbid in ids:
                raise ValueError(f"清單資料缺失或重複 {dbid}")
            ids.add(dbid)
            routes[county].append((county, district, code, label, dbid))
    if len(routes) != 22 or len(ids) < 3500 or not 0 <= (datetime.now(TW).date() - stamp).days <= 7:
        raise ValueError("全國清單過期或縣市數不符")
    return routes, stamp


def primary_plate(page):
    """Use one explicitly assigned vehicle, never route names or reserve vehicles."""
    fields = re.findall(r"<dt>\s*清運車輛車號\s*</dt>\s*<dd>(.*?)</dd>", page, re.S)
    if len(fields) != 1:
        return None
    # The registry mixes KEP7653, 095-BR and 877T7. Several routes list
    # multiple primary vehicles with no stop-to-vehicle assignment.
    match = re.fullmatch(r"([A-Z]{3}-?[0-9]{4}|[0-9]{3}-?[A-Z][A-Z0-9])"
                         r"(?:\s*\(備用車號:[A-Z0-9-]*\))?", unescape(fields[0]).strip())
    if match:
        plate = match[1].replace("-", "")
        return plate[:3] + "-" + plate[3:]
    return None


def route_pages(cache, route):
    county, district, code, label, dbid = route
    url = BASE + "LINEINFO&dbid=" + dbid
    page = download(url, cache / f"{dbid}-1.html")
    last = last_page(page, "LINEINFO&dbid=" + dbid)
    result, plates = [], set()
    for n in range(1, last + 1):
        if n != 1:
            page = download(url + f"&p={n}", cache / f"{dbid}-{n}.html")
        meta = [unescape(m).strip() for m in re.findall(r"<dd>(.*?)</dd>", page, re.S)]
        if meta[:3] != [county, district, code]:
            raise ValueError("明細與清單不符 " + dbid)
        if county == "高雄市":
            plates.add(primary_plate(page))
        items = [c for c, _ in rows(page)]
        if (n < last and len(items) != 50) or any(len(c) != 6 for c in items):
            raise ValueError("明細不完整 " + dbid)
        if n > 1 and (not items or result[-len(items):] == items):
            raise ValueError("明細頁重複或遺漏 " + dbid)
        result.extend(items)
    return result, plates.pop() if len(plates) == 1 else None


def weekdays(raw):
    if raw == "0":
        return "0000000"
    if not raw:
        return "???????"
    if not re.fullmatch("[日一二三四五六](?:、[日一二三四五六])*", raw):
        raise ValueError(f"未知收運日 {raw!r}")
    return "".join("1" if day in raw else "0" for day in "日一二三四五六")


def area(county, district):
    return county if not district or district == county + "環保局" else district


def parse_route(meta, records):
    county, district, code, label, dbid = meta
    stops = []
    for seq, name, clock, garbage, food, recycle in records:
        if not name or name in ("清運點名稱", "清運點名稱描述", "無", "無資料", "0", "-"):
            continue
        if not re.fullmatch(r"(?:[01]\d|2[0-4]):[0-5]\d", clock):
            continue
        flags = [weekdays(field) for field in (garbage, recycle, food)]
        if not any("1" in days for days in flags):
            continue
        # Some rows list different locations for each weekday, or an entire route
        # with multiple times. A single weekly reminder would be misleading.
        if (re.search(r"[\r\n]|[0-9]{1,2}[:：][0-9]{2}|每?[週周][一二三四五六日1-7]|星期", name)
                or re.search("暫停|停收|停運|停駛|不收|不清運|取消|隔週|隔周|寒暑|寒假|暑假|假日|[單雙][週周]", name + label)):
            flags = ["???????"] * 3
        stops.append([name, area(county, district), clock, None, None, *flags, label or code, None, "", dbid])
    return stops


def collect(cache, routes):
    """A bad HTTP response, mismatched ID or missing page invalidates the entire county."""
    stops, plates = [], {}
    empty, total = [], 0
    with ThreadPoolExecutor(max_workers=4) as pool:
        for meta, (raw, plate) in zip(routes, pool.map(lambda r: route_pages(cache, r), routes)):
            parsed = parse_route(meta, raw)
            total += len(raw)
            if not parsed:
                empty.append(meta[-1])
            elif plate:
                plates[meta[-1]] = plate
            stops.extend(parsed)
    if not stops or len(stops) < .98 * total or len(empty) > .05 * len(routes):
        raise ValueError(f"清運點不完整 {len(stops)}/{total}，無有效時刻路線數 {len(empty)}")
    if {s[1] for s in stops} != {area(*m[:2]) for m in routes}:
        raise ValueError("清單內有行政區未取得時刻")
    return sorted(stops, key=lambda s: (s[1], s[0], s[2], s[8], s[5:8])), plates

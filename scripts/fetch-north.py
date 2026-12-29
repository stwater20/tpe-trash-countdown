"""Download one official CSV, validate the whole result and replace that city's snapshot."""
import argparse
import csv
import io
import json
import re
import sys
import tempfile
import time
import unicodedata
from collections import Counter
from datetime import datetime, timedelta, timezone
from http.client import HTTPException
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen


OUT = Path(__file__).resolve().parents[1] / "data" / "tw"
UNKNOWN = "???????"
NONE = "0000000"
DAYS = "sunday monday tuesday wednesday thursday friday saturday".split()
KINDS = ("garbage", "recycling", "foodscraps")

# Government Open Data License 1.0. Only the stop fields below are published.
# New Taipei publishes daily. The other providers do not promise a fixed interval.
# Slug -> dataset number, CSV, minimum raw rows, expected area count.
SOURCES = {
    "new-taipei": (125664, "https://data.ntpc.gov.tw/api/datasets/edc3ad26-8ae7-4916-a00b-bc6048d19bf8/csv/file", 25000, 29),
    "yilan": (128901, "https://opendata.ilepb.gov.tw/ILEPB04004?format=csv&media=file", 9300, 12),
    "hsinchu-city": (67582, "https://7966.hccg.gov.tw/WEB/_IMP/API/CleanWeb/SummaryCsvForOpenData/City/hcc", 3200, 1),
}


def download(url):
    request = Request(url, headers={"User-Agent": "TaipeiTrashCountdown/1.0 (+https://tpe-trash-countdown.sectools.tw/)"})
    for attempt in range(3):
        try:
            with urlopen(request, timeout=35) as response:
                if response.status != 200 or response.headers.get_content_type() != "text/csv":
                    raise ValueError("Expected a complete CSV response")
                body = response.read(16_000_001)
                if len(body) > 16_000_000 or len(body) != int(response.headers.get("Content-Length", len(body))):
                    raise ValueError("Unexpected CSV byte count")
                return body.decode("utf-8-sig")
        except (URLError, TimeoutError, ConnectionError, HTTPException):
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def clock(text):
    match = re.fullmatch(r"([01]?\d|2[0-3]):([0-5]\d)(?::00)?", text)
    if not match:
        raise ValueError(f"Invalid clock time: {text!r}")
    return f"{int(match[1]):02}:{match[2]}"


def coordinates(row, lon="經度", lat="緯度"):
    x, y = float(row[lon]), float(row[lat])
    if not (121 < x < 122.2 and 24.2 < y < 25.5):
        raise ValueError(f"Out-of-range coordinates: {x}, {y}")
    return x, y


def days(text):
    """Convert official weekday numbers (1 Mon … 7 Sun) or Chinese day lists."""
    if not text or text == "0":
        return UNKNOWN
    raw = re.sub(r"週|周|星期|[、,.，]", "", text)
    digits = raw.translate(str.maketrans("日一二三四五六7", "01234560"))
    if not re.fullmatch("[0-6]+", digits):
        raise ValueError(f"Unrecognized weekdays: {text!r}")
    return "".join("1" if str(i) in digits else "0" for i in range(7))


def ntpc(row):
    # The GPS feed uses the same identifier. Keep all six digits, including zeros.
    if not re.fullmatch(r"[0-9]{6}", row["lineid"]):
        raise ValueError("Invalid New Taipei route identifier")
    encoded = {"Y": "1", "N": "0", "": "0"}
    flags = ["".join(encoded[row[kind + d]] for d in DAYS) for kind in KINDS]
    if flags == [NONE, NONE, NONE]:
        raise ValueError("Row has no service days")
    return [row["name"], row["city"], clock(row["time"]), *coordinates(row, "longitude", "latitude"),
            *flags, row["linename"], None, row["village"], row["lineid"]]


def hsinchu_days(route, name):
    # 竹市平日收運週一、二、四、五、六；另有週日定點車。站點、路線明示的限制優先。
    # https://www.hccepb.gov.tw/business-02.php?Bid=18&id=17
    name = unicodedata.normalize("NFKC", name)
    if re.search("停收|停駛|暫停|不收", name):
        return UNKNOWN
    stop_rule = re.search(r"(?:每週|\()([一二三四五六日1-7、]+)收運|"
                          r"\(([一二三四五六日](?:、[一二三四五六日])+)\)|([一二三四五六日、]+)收運$", name)
    if stop_rule:
        return days(stop_rule[stop_rule.lastindex])
    if re.search("週|周[一二三四五六日]|星期", name):
        return UNKNOWN
    route_rule = re.search(r"[周週]([一二三四五六日1-7]+(?:[、.][周週]?[一二三四五六日1-7]+)*)", route)
    if route_rule:
        return days(route_rule[1])
    return UNKNOWN if re.search("週|周|星期|停收|假日", route) else "0110111"


def timed_stop(row):
    route, name = row["清運路線名稱"], row["清潔公車停置地點"]
    start, end = clock(row["預估到達時間"]), clock(row["預估離開時間"])
    if end < start:
        raise ValueError("Departure precedes arrival")
    garbage = hsinchu_days(route, name)
    recycling = NONE if "無資收車" in name else days(row["回收日_星期幾"])
    if re.search("停收|停駛|暫停|不收", name):
        recycling = UNKNOWN
    return [name, "新竹市", start, None, None, garbage, recycling, UNKNOWN, route, end, ""]


def yilan(rows):
    # One row per weekday. Sunday is 7. The official calendar lists Wednesday
    # and Saturday as non-collection days. https://www.ilepb.gov.tw/Jobs/01011/03/
    # Do not fold a separately timed recycling vehicle into the garbage truck.
    grouped = {}
    for row in rows:
        route, name, day = row["路線名稱"], row["清運點名稱"], row["星期"]
        if not re.fullmatch("[1-7]", day):
            raise ValueError(f"Invalid Yilan day: {day!r}")
        district = row["鄉鎮市"].removesuffix("清潔隊")
        key = (name, district, clock(row["表定時間"]), *coordinates(row), route)
        service = grouped.setdefault(key, set())
        note = re.search(r"\(周([一二三四五六日、]+)\)", route)
        if note and days(note[1])[int(day) % 7] != "1":
            continue
        if day in ("3", "6") or "暑假停駛" in name or ("星期日停駛" in name and day == "7"):
            continue
        service.add(day)
    for (name, district, start, x, y, route), service in grouped.items():
        schedule = days("".join(sorted(service)))
        flags = (NONE, schedule, NONE) if "資源回收車" in route else (schedule, UNKNOWN, UNKNOWN)
        yield [name, district, start, x, y, *flags, route, None, ""]


def convert(city, text):
    # Each of these exports ends with a record terminator. A cut-off
    # last weekday flag otherwise appears to be an intentionally empty field.
    if not text.endswith(("\n", "\r")):
        raise ValueError("Incomplete final CSV record")
    reader = csv.DictReader(io.StringIO(text, newline=""), strict=True)
    if not reader.fieldnames or len(set(reader.fieldnames)) != len(reader.fieldnames):
        raise ValueError("Missing or duplicate CSV headers")
    rows, seen = [], set()
    for row in reader:
        if None in row or None in row.values():
            raise ValueError(f"Ragged CSV row at line {reader.line_num}")
        row = {k: v.strip() for k, v in row.items()}
        if city == "new-taipei":
            key = (row["lineid"], row["rank"])
        elif city == "hsinchu-city":
            key = (row["清運路線名稱"], row["順序"])
        else:
            key = tuple(row.values())
        if key in seen or (city != "yilan" and not all(key)):
            raise ValueError(f"Duplicate or missing identifier at line {reader.line_num}")
        seen.add(key)
        rows.append(row)

    _, _, minimum, n_areas = SOURCES[city]
    if len(rows) < minimum:
        raise ValueError(f"Unexpectedly few source rows: {len(rows)}")
    if city == "yilan":
        stops = list(yilan(rows))
        if len(stops) < 2800 or sum("1" in s[6] for s in stops) < 280:
            raise ValueError("Missing Yilan schedules or recycling routes")
    elif city == "new-taipei":
        stops = [ntpc(row) for row in rows]
        routes = {}
        for stop in stops:
            route = (stop[1], stop[8])
            if routes.setdefault(stop[11], route) != route:
                raise ValueError("Conflicting New Taipei route identifier")
    else:
        stops = [timed_stop(row) for row in rows]
    if any(not s[0] or not s[1] or not s[8] for s in stops):
        raise ValueError("Missing stop, area or route")
    if len({s[1] for s in stops}) != n_areas:
        raise ValueError("Incomplete district coverage")
    # Route IDs are auxiliary and do not participate in shared links or favorites.
    if len({tuple(s[:11]) for s in stops}) != len(stops):
        raise ValueError("Duplicate output schedules")
    return sorted(stops, key=lambda s: (s[1], s[0], s[2], s[8], s[3], s[4]))


def sync(city, directory=OUT):
    number, url, _, _ = SOURCES[city]
    stops = convert(city, download(url))
    source = f"https://data.gov.tw/dataset/{number}"
    target = directory / f"{city}.json"
    if target.exists():
        old = json.loads(target.read_text(encoding="utf-8"))
        if old["stops"] == stops and old["source"] == source:
            print(f"{city}: checked {len(stops)} schedules, unchanged")
            return
        # A partial file can still contain every district. Reject large drops locally too.
        before = Counter(s[1] for s in old["stops"])
        after = Counter(s[1] for s in stops)
        if any(after[area] < n * 0.95 for area, n in before.items()):
            raise ValueError("District lost over 5% of schedules, review before replacing snapshot")
        # Yilan can lose records for a single weekday without losing any sites.
        for kind in range(5, 8):
            for day in range(7):
                old_count = sum(s[kind][day] == "1" for s in old["stops"])
                new_count = sum(s[kind][day] == "1" for s in stops)
                if old_count >= 50 and new_count < old_count * 0.95:
                    raise ValueError("Weekly service coverage dropped by over 5%")
    today = datetime.now(timezone(timedelta(hours=8))).date().isoformat()
    data = {"updated": today, "source": source, "stops": stops}
    directory.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=directory, delete=False, mode="w", encoding="utf-8") as tmp:
        pending = Path(tmp.name)
        try:
            json.dump(data, tmp, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
            tmp.close()
            pending.chmod(0o644)
            pending.replace(target)
        finally:
            pending.unlink(missing_ok=True)
    print(f"{city}: saved {len(stops)} schedules")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--city", choices=SOURCES, required=True)
    try:
        sync(parser.parse_args().city)
    except (OSError, ValueError, KeyError, csv.Error, HTTPException) as error:
        sys.exit(f"Sync failed, previous snapshot retained: {error}")

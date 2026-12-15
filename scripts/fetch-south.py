"""Synchronize waste collection schedules from municipal open-data downloads."""

import argparse
from collections import Counter
from datetime import datetime, timedelta, timezone
from http.client import HTTPException
import json
from pathlib import Path
import re
import sys
from tempfile import NamedTemporaryFile
from urllib.request import Request, urlopen


DATA_DIR = Path(__file__).resolve().parents[1] / "data" / "tw"
TAIPEI = timezone(timedelta(hours=8))
UNKNOWN = "???????"
WEEKDAYS = "日一二三四五六"
TIME = re.compile(r"([01]?\d|2[0-4]):([0-5]\d)", flags=re.ASCII)
TAINAN = (
    "https://soa.tainan.gov.tw/Api/Service/Get/84df8cd6-8741-41ed-919c-5105a28ecd6d",
    "https://data.tainan.gov.tw/Resource/84df8cd6-8741-41ed-919c-5105a28ecd6d",
)
TAICHUNG = (
    "https://newdatacenter.taichung.gov.tw/api/v1/no-auth/resource.download?rid=68d1a87f-7baa-4b50-8408-c36a3a7eda68",
    "https://data.gov.tw/dataset/84004",
)
TAINAN_DISTRICTS = frozenset("""
    中西區 東區 南區 北區 安平區 安南區 永康區 歸仁區 新化區 左鎮區 玉井區 楠西區
    南化區 仁德區 關廟區 官田區 麻豆區 佳里區 西港區 七股區 將軍區 學甲區 北門區
    新營區 後壁區 白河區 東山區 六甲區 下營區 柳營區 鹽水區 善化區 大內區 山上區
    新市區 安定區
""".split())  # 龍崎區 is absent from the current municipal download.
TAICHUNG_DISTRICTS = frozenset("""
    中區 東區 南區 西區 北區 西屯區 南屯區 北屯區 豐原區 大里區 太平區 清水區
    沙鹿區 大甲區 東勢區 梧棲區 烏日區 神岡區 大肚區 大雅區 后里區 霧峰區 潭子區
    龍井區 外埔區 和平區 石岡區 大安區 新社區
""".split())


def download_json(url):
    request = Request(url, headers={"User-Agent": "Taiwan waste schedule sync/1.0"})
    with urlopen(request, timeout=45) as response:
        payload = response.read(30_000_001)
    if len(payload) > 30_000_000:
        raise ValueError("download exceeds 30 MB")
    return json.loads(payload.decode("utf-8-sig"))


def clock_time(value):
    match = TIME.fullmatch(value.strip())
    if not match:
        raise ValueError(f"invalid schedule time {value!r}")
    hour, minute = match.groups()
    return f"{int(hour):02}:{minute}"


def weekday_flags(value):
    value = value.strip()
    if value == "無清運":
        return "0000000"
    days = value.split("、")
    if not all(len(day) == 1 and day in WEEKDAYS for day in days):
        raise ValueError(f"unrecognized collection days {value!r}")
    return "".join("1" if day in days else "0" for day in WEEKDAYS)


def parse_tainan(payload):
    if not isinstance(payload, dict) or payload.get("success") is not True:
        raise ValueError("Tainan did not report a successful download")
    stops = []
    for row in payload["data"]:
        longitude, latitude = float(row["LONGITUDE"]), float(row["LATITUDE"])
        if not (119.8 <= longitude <= 120.8 and 22.8 <= latitude <= 23.5):
            raise ValueError(f"coordinate outside the Tainan area for {row['POINTNAME']!r}")
        stops.append([
            row["POINTNAME"].strip(), row["AREA"].strip(), clock_time(row["TIME"]),
            longitude, latitude, weekday_flags(row["WORKDAY"]),
            weekday_flags(row["RECYCLEDAY"]), UNKNOWN, f"路線 {row['ROUTEID']}",
            None, row["VILLAGE"].strip(),
        ])
        if re.search("暫停|停收|停駛|不收|隔週", stops[-1][0]):
            stops[-1][5:8] = [UNKNOWN] * 3
    return stops


def taichung_windows(row):
    windows = {}
    # The city columns run Monday (d1) through Sunday (d7).
    for kind, category in enumerate("gr"):
        for day in range(1, 8):
            start = row[f"{category}_d{day}_time_s"].strip()
            end = row[f"{category}_d{day}_time_e"].strip()
            if not start and end:
                raise ValueError("departure time without arrival")
            if not start:
                continue
            arrival = clock_time(start)
            departure = clock_time(end) if end else None
            if departure and departure < arrival:
                raise ValueError("departure before arrival")
            flags = windows.setdefault((arrival, departure), [list("0000000"), list("0000000")])
            flags[kind][day % 7] = "1"
    return windows


def parse_taichung(payload):
    if not isinstance(payload, list):
        raise ValueError("Taichung did not return a schedule list")
    stops = []
    rejected = 0
    for row in payload:
        task = row["task_type"].strip()
        if task == "往廠":
            continue
        if task not in {"定點", "沿街"}:
            raise ValueError(f"unrecognized Taichung service type {task!r}")
        try:
            windows = taichung_windows(row)
        except ValueError:
            rejected += 1
            continue
        for (arrival, departure), (garbage, recycling) in windows.items():
            if re.search("暫停|停收|停駛|不收|隔週", row["caption"]):
                garbage = recycling = UNKNOWN
            stops.append([
                row["caption"].strip(), row["area"].strip(), arrival, None, None,
                "".join(garbage), "".join(recycling), UNKNOWN,
                row["car_licence"].strip(), departure, row["village"].strip(),
            ])
    if rejected > min(50, len(payload) * 0.005):
        raise ValueError(f"too many Taichung stops have invalid times ({rejected})")
    if rejected:
        print(f"Taichung skipped {rejected} stops with invalid times", file=sys.stderr)
    return stops


CITIES = {
    "tainan": (TAINAN, parse_tainan, TAINAN_DISTRICTS, {"龍崎區"}, 13_500),
    "taichung": (TAICHUNG, parse_taichung, TAICHUNG_DISTRICTS, set(), 35_000),
}


def checked_stops(stops, required, optional, minimum, previous=()):
    if any(not stop[0] or not stop[1] for stop in stops):
        raise ValueError("blank stop name or district")
    unique = set(map(tuple, stops))
    district_counts = Counter(stop[1] for stop in unique)
    present = district_counts.keys()
    missing = required - present
    unexpected = present - (required | optional)
    if missing or unexpected or len(unique) < minimum:
        raise ValueError(
            f"unexpected coverage ({len(unique)} stops, missing {sorted(missing)}, "
            f"unknown {sorted(unexpected)})"
        )
    for district, old_count in Counter(stop[1] for stop in previous).items():
        if district_counts[district] < old_count * 0.90:
            raise ValueError(f"{district} dropped from {old_count} to {district_counts[district]} stops")
    return [list(stop) for stop in sorted(unique, key=lambda stop: (
        stop[1], stop[0], stop[2], stop[8], stop[9] or "", stop[10],
        stop[3] or 0, stop[4] or 0, stop[5], stop[6], stop[7],
    ))]


def update_city(city, directory=DATA_DIR):
    (url, source), parse, required, optional, minimum = CITIES[city]
    target = directory / f"{city}.json"
    previous = json.loads(target.read_text(encoding="utf-8")) if target.exists() else {}
    stops = checked_stops(parse(download_json(url)), required, optional, minimum,
                          previous.get("stops", ()))
    if previous.get("stops") == stops and previous.get("source") == source:
        return False, len(stops)

    # `updated` is the day our normalized snapshot changed. Upstream timestamps
    # on the catalog describe its metadata, and neither payload supplies a revision date.
    updated = datetime.now(TAIPEI).date().isoformat()
    directory.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=directory, delete=False) as pending:
        staged = Path(pending.name)
        try:
            pending.write(f'{{"updated":"{updated}","source":{json.dumps(source)},"stops":[\n')
            pending.write(",\n".join(json.dumps(stop, ensure_ascii=False, allow_nan=False,
                                                 separators=(",", ":")) for stop in stops))
            pending.write("\n]}\n")
            pending.close()
            staged.chmod(0o644)
            staged.replace(target)
        finally:
            staged.unlink(missing_ok=True)
    return True, len(stops)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--city", choices=CITIES, required=True)
    args = parser.parse_args()
    try:
        changed, count = update_city(args.city)
    except (OSError, HTTPException, ValueError, TypeError, KeyError, AttributeError) as error:
        print(f"{args.city}: {error}", file=sys.stderr)
        return 1
    print(f"{args.city}: {count} stops ({'updated' if changed else 'unchanged'})")
    return 0


if __name__ == "__main__":
    sys.exit(main())

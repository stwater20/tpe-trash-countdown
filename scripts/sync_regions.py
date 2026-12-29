"""Refresh regional schedules. Only validated snapshots get a live status."""
import argparse
from collections import Counter
from datetime import date, datetime, timedelta
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True
import hwms

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "tw"
MUNICIPAL = ("new-taipei", "hsinchu-city", "yilan")


def write(path, value):
    tmp = path.with_suffix(".tmp")
    tmp.write_bytes(value)
    tmp.replace(path)


def validate(stops, previous):
    if not stops:
        raise ValueError("沒有清運點")
    for row in stops:
        if len(row) not in (11, 12) or not row[0] or not row[1]:
            raise ValueError("清運點格式錯誤")
        if not all(isinstance(row[i], str) for i in (0, 1, 2, 8, 10)):
            raise ValueError("地點、路線或里名格式錯誤")
        for clock in [row[2]] + ([] if row[9] is None else [row[9]]):
            if not re.fullmatch(r"(?:[01]\d|2[0-4]):[0-5]\d", clock):
                raise ValueError(f"無效時刻 {clock}")
        if not all(re.fullmatch(r"[01?]{7}", days) for days in row[5:8]):
            raise ValueError("收運日格式錯誤")
        if row[3:5] != [None, None] and not (118 <= row[3] < 123 and 21 < row[4] < 27):
            raise ValueError("異常座標")
    counts = Counter(s[1] for s in stops)
    for district, old_n in Counter(s[1] for s in previous).items():
        if counts[district] < old_n * .9:
            raise ValueError(f"{district} 班表縮減超過 10%")
    # A missing weekday column can invalidate many reminders without losing rows.
    def coverage(rows):
        return Counter((s[1], service, day) for s in rows for service in range(5, 8)
                       for day, flag in enumerate(s[service]) if flag == "1")

    if previous:
        current = coverage(stops)
        for key, old_n in coverage(previous).items():
            if old_n >= 20 and current[key] < old_n * .8:
                raise ValueError(f"{key[0]} 週{'日一二三四五六'[key[2]]}收運異常減少")


def fetch(slug, path, cache, catalog):
    if slug in MUNICIPAL:
        script = ROOT / "scripts" / "fetch-north.py"
        subprocess.run([sys.executable, "-B", str(script), "--city", slug], check=True, timeout=360)
        return
    if not catalog:
        raise ValueError("缺少有效的全國路線清單")
    routes, stamp = catalog
    stops, plates = hwms.collect(cache, routes[hwms.CITY[slug]])
    previous = json.loads(path.read_bytes()) if path.exists() else {}
    if stops == previous.get("stops") and plates == previous.get("plates", {}):
        return
    metadata = {"updated": str(stamp), "source": hwms.INDEX}
    if plates:
        # Keep the route-to-plate mapping inside the same verified snapshot.
        metadata["plates"] = plates
    prefix = json.dumps(metadata, separators=(",", ":"))
    body = ",\n".join(json.dumps(s, ensure_ascii=False, separators=(",", ":")) for s in stops)
    write(path, (prefix[:-1] + ',"stops":[\n' + body + "\n]}\n").encode())


def refresh(slug, cache, catalog=None, directory=DATA):
    path, status = directory / (slug + ".json"), directory / (slug + ".status.json")
    old = path.read_bytes() if path.exists() else None
    now = datetime.now(hwms.TW).replace(microsecond=0)
    try:
        fetch(slug, path, cache, catalog)
        raw = path.read_bytes()
        content = json.loads(raw)
        stamp = date.fromisoformat(content["updated"])
        if stamp.isoformat() != content["updated"] or stamp > now.date():
            raise ValueError("班表日期異常")
        validate(content["stops"], json.loads(old)["stops"] if old else [])
        # One missed run plus a margin for Actions delays. A failed run invalidates immediately.
        expires = now + timedelta(days=2 if slug in MUNICIPAL else 9)
        record = dict(ok=True, checked=now.isoformat(), expires=expires.isoformat(),
                      version=hashlib.sha256(raw).hexdigest(), count=len(content["stops"]))
        if slug in hwms.CITY:
            record["catalog"] = str(catalog[1])
    except Exception as error:
        if old:
            write(path, old)
        elif path.exists():
            path.unlink()
        write(status, json.dumps(dict(ok=False, checked=now.isoformat())).encode() + b"\n")
        print(f"::error::{slug} 同步失敗，暫停倒數。{error}", flush=True)
        return False
    write(status, json.dumps(record, separators=(",", ":")).encode() + b"\n")
    print(f"{slug} verified {record['count']} rows", flush=True)
    return True


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("group", choices=("municipal", "national"))
    parser.add_argument("--city", action="append", help="Only check this city (can be repeated)")
    args = parser.parse_args()
    group = MUNICIPAL if args.group == "municipal" else hwms.CITY
    selected = args.city or [slug for slug in group if (DATA / f"{slug}.status.json").exists()]
    if not selected or not set(selected).issubset(group):
        parser.error("請選擇有效的縣市")
    DATA.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as folder:
        cache = Path(folder)
        catalog = None
        if args.group == "national":
            try:
                catalog = hwms.catalog(cache)
            except Exception as error:
                print(f"::error::全國路線清單無法驗證。{error}")
        results = [refresh(slug, cache, catalog) for slug in selected]
        return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())

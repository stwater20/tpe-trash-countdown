"""Offline fixtures for scripts/fetch-north.py. Run with python3 tests/test_north.py."""
import csv
import importlib.util
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("north", ROOT / "scripts" / "fetch-north.py")
north = importlib.util.module_from_spec(spec)
spec.loader.exec_module(north)


def ntpc_row(**changes):
    row = {kind + day: "" for day in north.DAYS for kind in north.KINDS}
    row.update(city="板橋區", village="文化里", name="測試路1號", linename="下午",
               lineid="001234", rank="1", longitude="121.53", latitude="25.02", time="7:08",
               garbagemonday="Y", garbagesaturday="Y", recyclingsunday="Y")
    return {**row, **changes}


def csv_text(*rows):
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=rows[0].keys())
    writer.writeheader()
    writer.writerows(rows)
    return output.getvalue()


class NorthTests(unittest.TestCase):
    def test_ntpc_independent_weekdays_and_missing_data(self):
        row = ntpc_row()
        self.assertEqual(north.ntpc(row), [
            "測試路1號", "板橋區", "07:08", 121.53, 25.02, "0100001", "1000000",
            "0000000", "下午", None, "文化里", "001234",
        ])
        for lineid in ("", "12345", "1234567", "１２３４５６", "1234-5", "A12345"):
            with self.subTest(lineid=lineid), self.assertRaises(ValueError):
                north.ntpc(ntpc_row(lineid=lineid))
        with self.assertRaises(KeyError):
            north.ntpc(dict(row, recyclingmonday="unrecognized"))
        with self.assertRaises(ValueError):
            north.ntpc(dict(row, time="24:90"))
        with self.assertRaises(ValueError):
            north.ntpc(dict(row, latitude="NaN"))

    def test_ntpc_route_id_only_change_and_ambiguous_rows(self):
        slug = "new-taipei"
        with tempfile.TemporaryDirectory() as tmp, patch.object(north, "download") as download, \
                patch.dict(north.SOURCES, {slug: (125664, "test", 1, 1)}):
            target = Path(tmp) / f"{slug}.json"
            download.return_value = csv_text(ntpc_row())
            north.sync(slug, Path(tmp))
            first = json.loads(target.read_bytes())["stops"][0]
            download.return_value = csv_text(ntpc_row(lineid="220001"))
            north.sync(slug, Path(tmp))
            previous = target.read_bytes()
            self.assertEqual(json.loads(previous)["stops"], [[*first[:11], "220001"]])
            for extra in (ntpc_row(rank="2", linename="晚間"), ntpc_row(lineid="220001")):
                with self.subTest(extra=extra), self.assertRaises(ValueError):
                    download.return_value = csv_text(ntpc_row(), extra)
                    north.sync(slug, Path(tmp))
                self.assertEqual(target.read_bytes(), previous)

    def test_missing_days_cannot_create_sunday_service(self):
        self.assertEqual(north.days("0"), north.UNKNOWN)
        self.assertEqual(north.days("7"), "1000000")
        self.assertEqual(north.days("日"), "1000000")

    def test_hsinchu_stop_and_route_exceptions(self):
        cases = [
            ("1-1(主、晚上)", "巷口", "0110111"),
            ("週日清一班", "路口", "1000000"),
            ("1-13金山(次、下午、周2.4.5.6路線)", "路口", "0010111"),
            ("下午周二五六", "路口", "0010011"),
            ("下午周一、周五", "路口", "0100010"),
            ("主、晚上", "路口（二、四、六收運）", "0010101"),
            ("主、晚上", "路口(每週6、國定假日停收)", "???????"),
        ]
        for route, name, expected in cases:
            with self.subTest(route=route, name=name):
                self.assertEqual(north.hsinchu_days(route, name), expected)
        row = {"清運路線名稱": "下午", "清潔公車停置地點": "光復路(無資收車)", "預估到達時間": "12:50:00",
               "預估離開時間": "13:00:00", "回收日_星期幾": "2，4，6", "駕駛": "不應輸出"}
        self.assertEqual(north.timed_stop(row), [
            "光復路(無資收車)", "新竹市", "12:50", None, None, "0110111", "0000000", "???????", "下午", "13:00", "",
        ])

    def test_yilan_sunday_and_recycling_run_are_separate(self):
        base = {"鄉鎮市": "宜蘭市清潔隊", "清運點名稱": "清運點", "表定時間": "17:00", "路線名稱": "路線一",
                "經度": "121.72", "緯度": "24.72"}
        rows = [dict(base, 星期="7"), dict(base, 星期="1"), dict(base, 星期="7", 路線名稱="資-路線一資源回收車")]
        schedules = list(north.yilan(rows))
        self.assertEqual(len(schedules), 2)
        self.assertEqual(schedules[0][1], "宜蘭市")
        self.assertEqual(schedules[0][5:8], ["1100000", "???????", "???????"])
        self.assertEqual(schedules[1][5:8], ["0000000", "1000000", "0000000"])
        conflicts = [dict(base, 星期="1", 路線名稱="三星區(周五)"), dict(base, 星期="7", 清運點名稱="路口(星期日停駛)")]
        self.assertTrue(all(s[5] == north.UNKNOWN for s in north.yilan(conflicts)))

    def test_incomplete_downloads_leave_snapshot_intact(self):
        slug = "hsinchu-city"
        header = "清運路線名稱,順序,清潔公車停置地點,預估到達時間,預估離開時間,回收日_星期幾\n"
        line = "測試,1,路口,16:00,16:05,1\n"
        payload = header + line + "測試,2,公園,16:10,16:15,5\n"
        with tempfile.TemporaryDirectory() as tmp, patch.object(north, "download") as download, \
                patch.dict(north.SOURCES, {slug: (67582, "test", 1, 1)}):
            target = Path(tmp) / f"{slug}.json"
            download.return_value = payload
            north.sync(slug, Path(tmp))
            old = json.loads(target.read_text(encoding="utf-8"))
            old["updated"] = "2025-01-02"
            target.write_text(json.dumps(old), encoding="utf-8")
            previous = target.read_bytes()
            north.sync(slug, Path(tmp))
            self.assertEqual(target.read_bytes(), previous, "Unchanged data must not advance the date")
            for bad in ("<html>Request rejected</html>", header, header + line, header + line * 2,
                        payload[:-2], payload.replace("16:15", "12:15")):
                with self.subTest(bad=bad), self.assertRaises((KeyError, ValueError)):
                    download.return_value = bad
                    north.sync(slug, Path(tmp))
                self.assertEqual(target.read_bytes(), previous)
            download.return_value = payload.replace("16:15", "16:20")
            north.sync(slug, Path(tmp))
            self.assertNotEqual(target.read_bytes(), previous)


if __name__ == "__main__":
    unittest.main()

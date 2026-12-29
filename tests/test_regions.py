from contextlib import redirect_stdout
from datetime import date, datetime, timedelta
import hashlib
from html import escape
import io
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch


SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
with patch.object(sys, "path", [str(SCRIPTS), *sys.path]):
    import hwms
    import sync_regions


NOW = datetime(2026, 1, 3, 0, 30, tzinfo=hwms.TW)
COUNTIES = ("高雄市", "新北市", "臺北市", "桃園市", "臺中市", "臺南市", "基隆市", "新竹市",
            "嘉義市", "新竹縣", "苗栗縣", "彰化縣", "南投縣", "雲林縣", "嘉義縣", "屏東縣",
            "宜蘭縣", "花蓮縣", "臺東縣", "澎湖縣", "金門縣", "連江縣")
ROUTE = ("高雄市", "鹽埕區", "E001", "測試線", "123")
STOP = ["大仁路211號", "鹽埕區", "16:30", None, None, "0100100", "0000000", "1000000",
        "測試線", None, ""]


class FrozenDatetime(datetime):
    @classmethod
    def now(cls, tz=None):
        return NOW.astimezone(tz)


def snapshot(stops, updated="2026-01-01"):
    return json.dumps({"updated": updated, "source": hwms.INDEX, "stops": stops},
                      ensure_ascii=False, indent=2).encode() + b"\n"


def table(records):
    return "<tbody>" + "".join("<tr>" + "".join(f"<td>{cell}</td>" for cell in row) + "</tr>"
                             for row in records) + "</tbody>"


def catalog_page(first, amount, stamp):
    records = [
        [COUNTIES[i % len(COUNTIES)], "測試區", "定點清運", f"E{i}",
         f'<a href="{hwms.BASE}LINEINFO&amp;dbid={i}">路線{i}</a>']
        for i in range(first, first + amount)
    ]
    return (f"資料更新日期：{stamp.year - 1911}年{stamp.month}月{stamp.day}日"
            f'<a href="{hwms.INDEX}&amp;p=35">末頁</a>' + table(records))


def detail_page(route, records, last=1):
    return ("".join(f"<dd>{escape(field)}</dd>" for field in route[:3])
            + f'<a href="{hwms.BASE}LINEINFO&amp;dbid={route[-1]}&amp;p={last}">末頁</a>'
            + table(records))


def local_download(_url, cache_file):
    return cache_file.read_text(encoding="utf-8")


class RegionSyncTests(TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.data = Path(temp.name)
        self.cache = self.data / "cache"
        self.cache.mkdir()
        now = patch.object(sync_regions, "datetime", FrozenDatetime)
        now.start()
        self.addCleanup(now.stop)

    def refresh(self, slug, catalog=None):
        with redirect_stdout(io.StringIO()):
            return sync_regions.refresh(slug, self.cache, catalog, directory=self.data)

    def get_status(self, city):
        return json.loads((self.data / f"{city}.status.json").read_bytes())

    def assert_failed_closed(self, city):
        status = self.get_status(city)
        self.assertIs(status["ok"], False)
        self.assertEqual(status["checked"], NOW.isoformat())
        self.assertNotIn("version", status)
        self.assertNotIn("expires", status)

    def test_municipal_success_hashes_exact_snapshot_and_expires_in_two_days(self):
        path = self.data / "yilan.json"
        raw = snapshot([STOP])
        with patch.object(sync_regions, "fetch", side_effect=lambda *args: path.write_bytes(raw)):
            self.assertTrue(self.refresh("yilan"))
        self.assertEqual(path.read_bytes(), raw)
        self.assertEqual(self.get_status("yilan"), {
            "ok": True, "checked": NOW.isoformat(), "expires": (NOW + timedelta(days=2)).isoformat(),
            "version": hashlib.sha256(raw).hexdigest(), "count": 1,
        })

    def test_national_success_uses_catalog_date_and_expires_in_nine_days(self):
        records = [["1", STOP[0], "24:05", "一、四", "日", "0"]]
        (self.cache / "123-1.html").write_text(detail_page(ROUTE, records), encoding="utf-8")
        stamp = date(2026, 1, 2)
        with patch.object(hwms, "download", side_effect=local_download):
            self.assertTrue(self.refresh("kaohsiung", ({"高雄市": [ROUTE]}, stamp)))
        raw = (self.data / "kaohsiung.json").read_bytes()
        schedule = json.loads(raw)
        self.assertEqual(schedule["updated"], "2026-01-02")
        self.assertEqual(schedule["source"], hwms.INDEX)
        self.assertEqual(schedule["stops"], [[STOP[0], STOP[1], "24:05", *STOP[3:], "123"]])
        self.assertEqual(self.get_status("kaohsiung"), {
            "ok": True, "checked": NOW.isoformat(), "expires": (NOW + timedelta(days=9)).isoformat(),
            "version": hashlib.sha256(raw).hexdigest(), "count": 1, "catalog": "2026-01-02",
        })

    def test_vehicle_changes_refresh_the_same_kaohsiung_stops(self):
        record = [["1", STOP[0], "18:30", "一、四", "日", "0"]]
        detail = self.cache / "123-1.html"
        revisions = [
            ("KEP7653(備用車號:992N6)", {"123": "KEP-7653"}),
            ("095-BR(備用車號:)", {"123": "095-BR"}),
            ("877T7(備用車號:992N6)", {"123": "877-T7"}),
            ("KEM3609(備用車號:) KEP6195(備用車號:)", {}),
            ("(備用車號:KEP7653)", {}),
            ("KEP-5790-1", {}),
            ("", {}),
        ]
        for text, expected in revisions:
            with self.subTest(text=text), patch.object(hwms, "download", side_effect=local_download):
                detail.write_text(detail_page(ROUTE, record) + f"<dt>清運車輛車號</dt>\n<dd>{text} </dd>", encoding="utf-8")
                self.assertTrue(self.refresh("kaohsiung", ({"高雄市": [ROUTE]}, date(2026, 1, 2))))
                raw = (self.data / "kaohsiung.json").read_bytes()
                self.assertEqual(json.loads(raw).get("plates", {}), expected)
                self.assertEqual(self.get_status("kaohsiung")["version"], hashlib.sha256(raw).hexdigest())

    def test_failed_import_does_not_replace_last_valid_snapshot(self):
        path = self.data / "yilan.json"
        stops = [STOP, ["清運點乙", "鼓山區", *STOP[2:]]]
        old = snapshot(stops)
        bad_imports = {
            "missing district": snapshot([STOP, ["同區另一點", *STOP[1:]]]),
            "invalid JSON": b"{",
            "non-ISO date": snapshot(stops, "2026/01/01"),
            "compact ISO date": snapshot(stops, "20260101"),
            "week-based ISO date": snapshot(stops, "2026-W01-4"),
            "future date": snapshot(stops, "2026-01-04"),
        }
        for failure, raw in bad_imports.items():
            with self.subTest(failure=failure):
                path.write_bytes(old)
                (self.data / "yilan.status.json").write_text('{"ok":true}', encoding="utf-8")
                with patch.object(sync_regions, "fetch", side_effect=lambda *args: path.write_bytes(raw)):
                    self.assertFalse(self.refresh("yilan"))
                self.assertEqual(path.read_bytes(), old)
                self.assert_failed_closed("yilan")

    def test_invalid_stop_fields_are_rejected(self):
        for field, value in ((0, ""), (2, "25:00"), (5, "010010"), (9, "18:60")):
            with self.subTest(field=field, value=value):
                row = STOP.copy()
                row[field] = value
                with self.assertRaises(ValueError):
                    sync_regions.validate([row], [])
        with self.assertRaisesRegex(ValueError, "異常座標"):
            sync_regions.validate([[*STOP[:3], 0, 0, *STOP[5:]]], [])

    def test_failed_initial_fetch_replaces_or_creates_disabled_status(self):
        path = self.data / "yilan.json"
        status = self.data / "yilan.status.json"
        for had_status in (False, True):
            with self.subTest(had_status=had_status):
                status.unlink(missing_ok=True)
                if had_status:
                    status.write_text('{"ok":true}', encoding="utf-8")
                with patch.object(sync_regions, "fetch", side_effect=lambda *args: path.write_bytes(b"{")):
                    self.assertFalse(self.refresh("yilan"))
                self.assertFalse(path.exists())
                self.assert_failed_closed("yilan")

    def test_missing_detail_page_disables_city_without_replacing_snapshot(self):
        old = snapshot([STOP])
        path = self.data / "kaohsiung.json"
        path.write_bytes(old)
        first_page = [[str(i), f"測試街{i}號", "16:30", "一", "0", "0"] for i in range(1, 51)]
        (self.cache / "123-1.html").write_text(detail_page(ROUTE, first_page, 2), encoding="utf-8")
        with patch.object(hwms, "download", side_effect=local_download):
            self.assertFalse(self.refresh("kaohsiung", ({"高雄市": [ROUTE]}, NOW.date())))
        self.assertEqual(path.read_bytes(), old)
        self.assert_failed_closed("kaohsiung")


class HwmsTests(TestCase):
    def test_ambiguous_service_keeps_the_official_text_without_reminders(self):
        for name in ["站前（暫停）", "一、甲地\n三、乙地", "週二、四", "16:10 A 17:05 B"]:
            row, = hwms.parse_route(ROUTE, [["1", name, "16:10", "一、三", "一", "二"]])
            self.assertEqual(row[0], name)
            self.assertEqual(row[5:8], ["???????"] * 3)

    def test_equal_row_counts_cannot_mask_a_missing_weekday(self):
        old = [STOP[:]] * 25
        new = [STOP[:5] + ["0100000"] + STOP[6:]] * 25
        with self.assertRaisesRegex(ValueError, "週四"):
            sync_regions.validate(new, old)

    def test_catalog_validates_public_dates_and_pagination(self):
        def catalog_pages(stamp):
            return {f"index-{page}.html": catalog_page((page - 1) * 100 + 1, 100, stamp)
                    for page in range(1, 36)}

        pages = catalog_pages(NOW.date())
        cases = {
            "fresh": pages,
            "stale": catalog_pages(NOW.date() - timedelta(days=8)),
            "future": catalog_pages(NOW.date() + timedelta(days=1)),
            "inconsistent": dict(pages, **{"index-2.html": catalog_page(101, 100, NOW.date() - timedelta(days=1))}),
            "truncated": dict(pages, **{"index-2.html": catalog_page(101, 99, NOW.date())}),
            "duplicate": dict(pages, **{"index-2.html": pages["index-1.html"]}),
        }
        expected = {
            "stale": "過期", "future": "過期", "inconsistent": "分頁更新日期不一致",
            "truncated": "清單缺頁", "duplicate": "重複",
        }
        for case, pages in cases.items():
            with self.subTest(case=case), patch.object(hwms, "datetime", FrozenDatetime), \
                    patch.object(hwms, "download", side_effect=lambda url, path: pages[path.name]) as get:
                if case == "fresh":
                    catalog, stamp = hwms.catalog(Path("unused-cache"))
                    self.assertEqual(stamp, NOW.date())
                    self.assertEqual(set(catalog), set(COUNTIES))
                    self.assertEqual(sum(map(len, catalog.values())), 3500)
                    self.assertEqual(get.call_count, 35)
                    self.assertEqual(get.call_args.args[0], f"{hwms.INDEX}&p=35")
                else:
                    with self.assertRaisesRegex(ValueError, expected[case]):
                        hwms.catalog(Path("unused-cache"))

    def test_route_detail_reads_next_page_and_rejects_wrong_or_repeated_page(self):
        first = [[str(i), f"測試街{i}號", "16:30", "一", "0", "六"] for i in range(1, 51)]
        last = [["51", "測試街51號", "24:05", "日", "五", "0"]]
        different_route = (ROUTE[0], "鼓山區", *ROUTE[2:])
        start = detail_page(ROUTE, first, last=2)
        with patch.object(hwms, "download", side_effect=[start, detail_page(ROUTE, last)]) as get:
            self.assertEqual(hwms.route_pages(Path("unused-cache"), ROUTE), (first + last, None))
            self.assertEqual(get.call_args.args[0], f"{hwms.BASE}LINEINFO&dbid=123&p=2")
        plates = ["<dt>清運車輛車號</dt><dd>KEP7653</dd>", "<dt>清運車輛車號</dt><dd>KEP7654</dd>"]
        for second, expected in [(plates[0], "KEP-7653"), (plates[1], None), ("", None)]:
            pages = [start + plates[0], detail_page(ROUTE, last) + second]
            with patch.object(hwms, "download", side_effect=pages):
                self.assertEqual(hwms.route_pages(Path("unused-cache"), ROUTE), (first + last, expected))
        for page, message in ((detail_page(different_route, last), "明細與清單不符"),
                              (detail_page(ROUTE, []), "重複或遺漏"),
                              (detail_page(ROUTE, first), "重複或遺漏"),
                              (detail_page(ROUTE, [last[0][:-1]]), "明細不完整")):
            with self.subTest(message=message), patch.object(hwms, "download", side_effect=[start, page]):
                with self.assertRaisesRegex(ValueError, message):
                    hwms.route_pages(Path("unused-cache"), ROUTE)

    def test_route_flags_preserve_sunday_unknown_and_explicit_no_service(self):
        without_label = (*ROUTE[:3], "", ROUTE[-1])
        raw = [
            ["1", "測試街1號", "24:07", "日、二", "0", "六"],
            ["2", "測試街2號", "18:30", "", "四", "0"],
            ["3", "測試街3號", "18:30", "0", "0", "0"],
        ]
        first, second = hwms.parse_route(without_label, raw)
        self.assertEqual(first[2:9], ["24:07", None, None, "1010000", "0000001", "0000000", "E001"])
        self.assertEqual(second[5:8], ["???????", "0000000", "0000100"])
        with self.assertRaises(ValueError):
            hwms.weekdays("每週二、六")

    def test_collect_rejects_a_district_with_no_valid_stop(self):
        # Only one unavailable route out of 21, so the citywide row and route
        # ratios alone would accept the result without the district check.
        routes = [(*ROUTE[:-1], str(route_id)) for route_id in range(20)]
        routes.append((ROUTE[0], "鼓山區", *ROUTE[2:-1], "20"))
        valid = [[str(i), f"測試街{i}號", "16:30", "一", "0", "六"] for i in range(1, 4)]

        def load_route(_cache, route):
            return ([["1", "無資料", "", "", "", ""]] if route[1] == "鼓山區" else valid), None

        with patch.object(hwms, "route_pages", side_effect=load_route):
            with self.assertRaisesRegex(ValueError, "行政區未取得"):
                hwms.collect(Path("unused-cache"), routes)

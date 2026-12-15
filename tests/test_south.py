import importlib.util
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, main
from unittest.mock import patch


SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "fetch-south.py"
SPEC = importlib.util.spec_from_file_location("fetch_south", SCRIPT)
south = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(south)


class SouthScheduleTests(TestCase):
    def test_tainan_keeps_weekdays_separate_and_preserves_after_midnight_time(self):
        row = dict(POINTNAME="測試清運點", AREA="東區", TIME="24:05", WORKDAY="一、四",
                   RECYCLEDAY="日", LONGITUDE=120.2, LATITUDE=23.0, ROUTEID="9", VILLAGE="某里")
        [stop] = south.parse_tainan({"success": True, "data": [row]})
        self.assertEqual(stop, ["測試清運點", "東區", "24:05", 120.2, 23.0, "0100100",
                                "1000000", "???????", "路線 9", None, "某里"])
        self.assertEqual(south.weekday_flags("無清運"), "0000000")
        with self.assertRaises(ValueError):
            south.weekday_flags("一、六（隔週）")
        with self.assertRaises(ValueError):
            south.weekday_flags("日一")
        with self.assertRaises(ValueError):
            south.parse_tainan({"success": True, "data": [dict(row, LATITUDE=0)]})

    def test_taichung_preserves_different_category_and_weekday_windows(self):
        row = dict(caption="測試清運點", area="東區", village="某里", car_licence="ABC-123",
                   task_type="沿街")
        row.update({f"{category}_d{day}_time_{edge}": "" for category in "gr"
                    for day in range(1, 8) for edge in "se"})
        row.update(g_d1_time_s="9:05", g_d1_time_e="09:10", r_d1_time_s="09:05",
                   r_d1_time_e="09:10", r_d2_time_s="20:31", g_d7_time_s="22:01")
        stops = south.parse_taichung([row, dict(row, task_type="往廠")])
        windows = {stop[2]: (stop[3:8], stop[9]) for stop in stops}
        self.assertEqual(windows, {
            "09:05": ([None, None, "0100000", "0100000", "???????"], "09:10"),
            "20:31": ([None, None, "0000000", "0010000", "???????"], None),
            "22:01": ([None, None, "1000000", "0000000", "???????"], None),
        })
        with self.assertRaisesRegex(ValueError, "invalid times"):
            south.parse_taichung([dict(row, g_d1_time_s=""), row])

    def test_unchanged_and_invalid_imports_preserve_the_existing_snapshot(self):
        stop = ["測試清運點", "東區", "09:00", None, None, "0100000", "0000000",
                "???????", "測試路線", None, "某里"]
        settings = (south.TAINAN, lambda data: data, {"東區"}, set(), 1)
        with TemporaryDirectory() as folder, patch.dict(south.CITIES, tainan=settings):
            directory = Path(folder)
            path = directory / "tainan.json"
            original = json.dumps({"updated": "2020-01-01", "source": south.TAINAN[1],
                                   "stops": [stop]})
            path.write_text(original, encoding="utf-8")
            with patch.object(south, "download_json", return_value=[stop, stop]):
                self.assertEqual(south.update_city("tainan", directory), (False, 1))
            with patch.object(south, "download_json", return_value=[]):
                with self.assertRaises(ValueError):
                    south.update_city("tainan", directory)
            with patch.object(south, "download_json", side_effect=TimeoutError("offline")):
                with self.assertRaises(TimeoutError):
                    south.update_city("tainan", directory)
            self.assertEqual(path.read_text(encoding="utf-8"), original)

            revised = ["測試清運點（修正）", *stop[1:]]
            with patch.object(south, "download_json", return_value=[revised]):
                self.assertEqual(south.update_city("tainan", directory), (True, 1))
            snapshot = json.loads(path.read_text(encoding="utf-8"))
            self.assertNotEqual(snapshot["updated"], "2020-01-01")
            self.assertEqual(snapshot["stops"], [revised])
            self.assertEqual(list(directory.iterdir()), [path])

    def test_drop_in_a_single_district_is_detected(self):
        first = ["點一", "東區", "09:00", None, None, "0100000", "0000000", "???????", "", None, ""]
        second = ["點二", *first[1:]]
        elsewhere = [first[0], "西區", *first[2:]]
        with self.assertRaisesRegex(ValueError, "東區 dropped from 2 to 1 stops"):
            south.checked_stops([first, elsewhere], {"東區", "西區"}, set(), 2,
                                [first, second, elsewhere])


if __name__ == "__main__":
    main()

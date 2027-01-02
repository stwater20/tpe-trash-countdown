"""Protect exceptions from New Taipei's 2027 Lunar New Year schedule, attachment 2."""
import json
from collections import Counter
from pathlib import Path
from unittest import TestCase


DATA = json.loads((Path(__file__).resolve().parents[1] / "data/ntpc-spring-2027.json").read_bytes())
SITES = DATA["sites"]


def open_sites(area, date):
    return {s["address"]: s["hours"][date] for s in SITES if s["area"] == area and date in s["hours"]}


class NewTaipeiSpringTests(TestCase):
    def test_unique_sites_and_dates(self):
        # Repeated Sanchong and Gongliao locations have different hours on different days.
        self.assertEqual(len(SITES), 72)
        self.assertEqual(len({(s["area"], s["address"]) for s in SITES}), len(SITES))
        self.assertEqual(len({s["area"] for s in SITES}), 28)
        self.assertEqual(Counter(date for s in SITES for date in s["hours"]), {
            "2027-02-04": 5, "2027-02-05": 49, "2027-02-06": 56,
            "2027-02-07": 48, "2027-02-08": 56, "2027-02-09": 4,
        })

    def test_times_are_ordered_and_do_not_overlap(self):
        clock = r"(?:[01]\d|2[0-3]):[0-5]\d"
        for site in SITES:
            self.assertTrue(site["hours"])
            for day, periods in site["hours"].items():
                with self.subTest(address=site["address"], day=day):
                    self.assertTrue(periods)
                    last_end = "00:00"
                    for period in periods:
                        self.assertRegex(period, rf"^{clock}–(?:{clock}|24:00)$")
                        start, end = period.split("–")
                        self.assertLessEqual(last_end, start)
                        self.assertLess(start, end)
                        last_end = end

    def test_relocations_and_service_exceptions(self):
        eve, first, second = "2027-02-05", "2027-02-06", "2027-02-07"
        self.assertEqual(open_sites("鶯歌區", eve), {
            "仁愛路66號（山姆幼兒園對面空地）": ["08:30–15:00"], "環河路175-18號": ["06:00–22:00"],
        })
        self.assertEqual(open_sites("鶯歌區", first)["建國路108號前"], ["08:30–13:30"])
        self.assertEqual(open_sites("貢寮區", first), {
            "台二線97K貢寮區清潔隊資收場": ["08:30–11:30", "13:30–16:00"],
        })
        self.assertEqual(open_sites("三重區", eve)["自強路4段84號"], ["19:00–21:00"])
        self.assertEqual(open_sites("三重區", first)["自強路4段84號"], ["13:00–16:00"])
        self.assertEqual(open_sites("中和區", second), {"和城路1段271巷1號": ["00:00–24:00"]})
        self.assertEqual(open_sites("瑞芳區", first)["第一市場旁"], ["09:30–10:00", "13:00–14:00", "19:30–20:30"])
        self.assertIn("瓊林路34號", open_sites("新莊區", "2027-02-04"))
        self.assertNotIn("瓊林路34號", open_sites("新莊區", "2027-02-09"))

    def test_pins_have_paired_coordinates_and_attribution(self):
        sources = {item["name"] for item in DATA["sources"]}
        for site in SITES:
            with self.subTest(address=site["address"]):
                lat, lon = site["lat"], site["lon"]
                if lat is None:
                    self.assertIsNone(lon)
                    self.assertNotIn("geoSource", site)
                    continue
                self.assertTrue(24.5 < lat < 25.5 and 120.9 < lon < 122.1)
                self.assertIn(site["geoSource"], sources)
                self.assertTrue(site["geoAddress"])
                if "OpenStreetMap" in site["geoSource"]:
                    self.assertNotEqual("osmNode" in site, "osmWay" in site)

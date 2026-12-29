"""Check location labels and cross-district links without rebuilding the site."""
from pathlib import Path
import runpy
import sys
from unittest import TestCase
from unittest.mock import patch
from urllib.parse import unquote


SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
with patch.object(sys, "path", [str(SCRIPTS), *sys.path]):
    pages = runpy.run_path(str(SCRIPTS / "build-pages.py"))


class TaipeiPageTests(TestCase):
    def test_examples_use_primary_roads_and_distinct_addresses(self):
        rows = [["臺北市大安區仁愛路3段與建國南路口", "民輝里"]] * 4
        rows += [["八德路二段1號", "民輝里"], ["大安區八德路2段2號", "民輝里"]]
        text = pages["local_examples"]("大安區", rows, road=False)
        self.assertIn("八德路二段、仁愛路三段", text)
        self.assertNotIn("建國南路", text)
        self.assertEqual(pages["local_examples"]("北投區", [["石牌公園", ""]], road=False), "")

    def test_shared_sections_link_only_to_other_districts(self):
        districts = {"大安區": "三段、四段", "信義區": "四段、五段", "南港區": "五段、六段、七段"}
        nav = unquote(pages["cross_district_links"]("大安區", "忠孝東路", districts))
        self.assertIn("../../信義區/忠孝東路/", nav)
        self.assertIn("信義區忠孝東路四段、五段", nav)
        self.assertIn("../../南港區/忠孝東路/", nav)
        self.assertNotIn("大安區", nav)
        self.assertEqual(pages["cross_district_links"]("信義區", "松山路", {"信義區": ""}), "")

    def test_location_hierarchy_and_source_date(self):
        page = pages["timetable_ld"]("時間表", "摘要", "https://example.com/", "2027/01/02", "大安區", "民輝里")
        self.assertEqual(page["dateModified"], "2027-01-02")
        village = page["spatialCoverage"]
        self.assertEqual(village["name"], "民輝里")
        district = village["containedInPlace"]
        self.assertEqual(district["name"], "大安區")
        self.assertEqual(district["containedInPlace"]["name"], "台北市")

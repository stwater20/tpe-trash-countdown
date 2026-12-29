import json
from pathlib import Path
import re
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import district_pages


class DistrictPagesTest(unittest.TestCase):
    def test_examples_only_match_confirmed_in_district(self):
        def row(area, address, village, days="0110111"):
            return [address, area, "19:00", None, None, days, "0000000", "0000000", "", "", village]

        areas = {"板橋區": ["文化路", "大觀路", "府中路", "文化里"], "中和區": ["大觀路"]}
        snapshot = {"stops": [row("板橋區", "文化路", "文化里"), row("板橋區", "府中路", "", "???????"),
                              row("中和區", "大觀路", "")]}
        self.assertEqual(district_pages.local_examples(areas, snapshot),
                         {"板橋區": ["文化路", "文化里"], "中和區": ["大觀路"]})
        self.assertEqual(district_pages.local_examples(areas, None), areas)

    def test_area_page_metadata_and_navigation(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "new-taipei").mkdir()
            urls = district_pages.build(root, "https://example.com/", str, "new-taipei", "新北市",
                                        {"板橋區": ["文化路"], "三峽區": []}, "環保局", "https://example.org/",
                                        " data-map", "", {"板橋區"}, None)
            page, empty = [(root / "new-taipei" / area / "index.html").read_text("utf-8")
                           for area in ("板橋區", "三峽區")]
            schema = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', page)[1])[1]
            self.assertEqual(schema["url"], urls[0])
            self.assertIn("文化路", schema["description"])
            self.assertEqual(schema["spatialCoverage"]["containedInPlace"]["name"], "新北市")
            self.assertIn("清運點地圖與資源回收日", schema["name"])
            self.assertIn('>三峽區</a>', page)
            self.assertNotIn("下方地名", empty)
            self.assertNotIn("資源回收日", empty)

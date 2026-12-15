"""Check all generated pages, including map and countdown deep links, without a network."""
import html
import json
import re
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
from xml.etree import ElementTree


site = "https://tpe-trash-countdown.sectools.tw/"
urls = [node.text for node in ElementTree.parse("sitemap.xml").findall(".//{*}loc")]
assert len(urls) == len(set(urls)), "Duplicate sitemap URL"
keys = set()
for district in Path("data").glob("*區.json"):
    for stop in json.loads(district.read_text("utf-8"))["stops"]:
        village = f"{district.stem}~{stop[1]}"
        keys.update((district.stem, village, f"{village}~{stop[0]}|{stop[2]}|{stop[8]}"))

checked = 0
for url in urls:
    path = Path(unquote(urlsplit(url).path[1:])) / "index.html"
    src = path.read_text("utf-8")
    for tag in re.findall(r'<script type="application/ld\+json">(.*?)</script>', src, flags=re.S):
        json.loads(tag)
    canonical = re.search('<link rel="canonical" href="(.*?)"', src)[1]
    assert url == canonical, (path, canonical, url)
    body = src.split("<body>")[1].split("<script>")[0]
    if path != Path("privacy/index.html"):
        assert re.search(r'<a href="(?:\.\./)*privacy/"', body), ("missing privacy link", path)
    for href in re.findall('href="([^"]+)"', body):
        loc = urlsplit(urljoin(site if "<base" in src else url, html.unescape(href)))
        if loc.netloc != urlsplit(site).netloc:
            continue
        file = Path(unquote(loc.path[1:]))
        if loc.path.endswith("/"):
            file = file / "index.html"
        assert file.is_file(), (path, href)
        if loc.path == "/" and loc.fragment:
            checked += 1
            assert unquote(loc.fragment) in keys, (path, href)

print(f"Checked {len(urls)} unique pages and {checked} app links")

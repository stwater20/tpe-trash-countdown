"""Check all generated pages, including map and countdown deep links, without a network."""
import html
import json
import re
from pathlib import Path
from urllib.parse import quote, unquote, urljoin, urlsplit
from xml.etree import ElementTree


site = "https://tpe-trash-countdown.sectools.tw/"
urls = [node.text for node in ElementTree.parse("sitemap.xml").findall(".//{*}loc")]
assert len(urls) == len(set(urls)), "Duplicate sitemap URL"
catalog = json.loads(Path("scripts/districts.json").read_bytes())
for slug, areas in catalog.items():
    city = Path(slug, "index.html").read_text("utf-8")
    snapshot = Path("data/tw", slug + ".json")
    if snapshot.is_file():
        stops = json.loads(snapshot.read_bytes())["stops"]
        confirmed = {s[1] for s in stops if any("1" in flags for flags in s[5:8])}
        recycling = {s[1] for s in stops if "1" in s[6]}
        assert set(areas) <= confirmed, (slug, set(areas) - confirmed)
    for area in areas:
        route = f"{slug}/{quote(area)}/"
        assert site + route in urls and f'href="{route}"' in city, route
        page = Path(slug, area, "index.html").read_text("utf-8")
        assert f'data-region="{slug}" data-district="{area}"' in page, route
        if snapshot.is_file() and area not in recycling:
            assert "資源回收日" not in page, route
        assert 'src="assets/regions.js?v=' in page and 'src="assets/district.js?v=' in page, route
keys = set()
for district in Path("data").glob("*區.json"):
    for stop in json.loads(district.read_text("utf-8"))["stops"]:
        village = f"{district.stem}~{stop[1]}"
        keys.update((district.stem, village, f"{village}~{stop[0]}|{stop[2]}|{stop[8]}"))

checked = 0
titles, descriptions = set(), set()
for url in urls:
    path = Path(unquote(urlsplit(url).path[1:])) / "index.html"
    src = path.read_text("utf-8")
    head = src.split("</head>", 1)[0]
    title = re.findall(r"<title>([^<]+)</title>", head)
    desc = re.findall(r'<meta name="description" content="([^"]+)">', head)
    assert len(title) == len(desc) == 1, ("missing or duplicate search metadata", path)
    title, desc = html.unescape(title[0]).strip(), html.unescape(desc[0]).strip()
    assert title and title not in titles, ("empty or repeated title", path)
    assert desc and desc not in descriptions, ("empty or repeated description", path)
    titles.add(title)
    descriptions.add(desc)
    for tag in re.findall(r'<script type="application/ld\+json">(.*?)</script>', src, flags=re.S):
        data = json.loads(tag)
        if isinstance(data, dict) and data.get("@type") == "WebApplication":
            assert data["url"] == url and data["description"] == desc, path
            assert data["inLanguage"] == re.search(r'<html lang="([^"]+)"', head)[1], path
            for attr, expected in [('property="og:title"', title), ('property="og:description"', desc),
                                   ('name="twitter:title"', title), ('name="twitter:description"', desc)]:
                values = re.findall(rf'<meta {attr} content="([^"]+)">', head)
                assert list(map(html.unescape, values)) == [expected], (path, attr)
    canonical = re.search('<link rel="canonical" href="(.*?)"', src)[1]
    assert url == canonical, (path, canonical, url)
    body = src.split("<body>")[1].split("<script>")[0]
    if 'id="q"' in body or path.parts[0] == "trucks":
        assert body.count('id="stickers"') == 1, path
        assert body.count('class="support-note"') == 1, path
        assert "碳吉的家" not in body and "Tanji’s Home" not in body, path
        story = re.search(r'class="sticker-stories" href="((?:\.\./)*stickers/(?:[a-z]+/)?)"', body)
        assert story, path
        episode = urljoin(site if "<base" in src else url, story[1])
        assert episode in urls, path
        if 'id="q"' in body:
            assert body.index('id="lookup"') < body.index('id="stickers"'), path
            if 'class="districts' in body:
                assert body.index('class="districts') < body.index('id="stickers"'), path
        assert body.count('href="https://store.line.me/stickershop/product/39010232/zh-Hant"') == 1, path
        samples = re.findall(r'(?:src|data-motion)="([^"]*assets/stickers/[^"]+)"', body)
        assert len(set(samples)) == 4, path
        episode_path = Path(urlsplit(episode).path[1:]) / "index.html"
        art = re.findall(r'data-motion="[^"]*assets/stickers/([^"]+)"', episode_path.read_text("utf-8"))
        assert sorted(art) == sorted(s.split("/")[-1] for s in samples if "-motion.webp" in s), path
        for sample in samples:
            media = urlsplit(urljoin(site if "<base" in src else url, sample))
            assert media.netloc == urlsplit(site).netloc and Path(media.path[1:]).is_file(), (path, sample)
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

print(f"Checked {len(urls)} unique pages, titles, descriptions and {checked} app links")

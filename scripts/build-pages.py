#!/usr/bin/env python3
"""由 data/*.json 產生各行政區、各里、跨里道路的靜態查詢頁與 sitemap.xml。

讓搜尋引擎直接索引「大安區民輝里垃圾車時間」這類長尾關鍵字；
每個清運點連回首頁的可分享網址（#行政區~里~stopKey），開啟即顯示倒數與日曆。
"""
import hashlib
import json
import re
import shutil
import sys
from html import escape
from functools import lru_cache
from pathlib import Path
from urllib.parse import quote

# 自動更新工作會提交產生的檔案，避免把 Python 模組快取也納入。
sys.dont_write_bytecode = True
from guides import build_guides
import regions
import season
import spring_page
import album
import stickers
import trucks

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://tpe-trash-countdown.sectools.tw/"
DISTRICT_DIR = re.compile(r"^[一-鿿]+區$")
TAIPEI_PAGES_UPDATED = "2027-01-02"
DATASET = "https://data.taipei/dataset/detail?id=6bb3304b-4f46-4bb0-8cd1-60c66dcd1cae"
TODAY_DIR = "今天有垃圾車嗎"
TODAY_UPDATED = "2027-01-02"
BINS_DIR = "行人清潔箱"
PRIVACY_URL = SITE + "privacy/"
PRIVACY_UPDATED = "2026-12-29"
BINS_DATASET = "https://data.gov.tw/dataset/121355"
CLOTHES_DIR = "舊衣回收箱"
CLOTHES_PUBLISHED = "2026-12-18"
CLOTHES_DATASET = "https://data.gov.tw/dataset/147163"
# 官方將瑞光路 112 巷的清運點從舊資料的「瑞元里」更正為湖元里。
VILLAGE_REDIRECTS = {"內湖區": {"瑞元里": "湖元里"}}
ROMAN = {"中正區": "Zhongzheng", "大同區": "Datong", "中山區": "Zhongshan", "松山區": "Songshan", "大安區": "Da'an", "萬華區": "Wanhua",
         "信義區": "Xinyi", "士林區": "Shilin", "北投區": "Beitou", "內湖區": "Neihu", "南港區": "Nangang", "文山區": "Wenshan"}
WD = "日一二三四五六"
WEEK = (1, 2, 3, 4, 5, 6, 0)
REGULAR = "0110111"
SERVICES = ("一般垃圾", "資源回收", "廚餘")
GUIDES = (("停收日曆", "查停收日曆"), ("資源回收", "看資源回收分類"), ("垃圾車提醒", "設定垃圾車提醒"))
_ICONS = {
    "truck": '<path d="M2.5 6.5h11v10h-11zM13.5 9.5h4.2l3.3 3.8v3.2h-7.5"/><circle cx="7" cy="17.5" r="2"/><circle cx="17" cy="17.5" r="2"/>',
    "calendar": '<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
    "recycle": '<path d="M19.5 12a7.5 7.5 0 0 1-13.4 4.6M4.5 12a7.5 7.5 0 0 1 13.4-4.6"/><path d="M18.4 3.5v4.3h-4.3M5.6 20.5v-4.3h4.3"/>',
    "leaf": '<path d="M5 19.5C5 11 10 5 20 4.5c0 10-6 15-14 15"/><path d="M5 19.5c3-4.5 6.5-7.5 10.5-9.5"/>',
    "bin": '<path d="M5 8h14l-1.3 12h-11.4zM3.5 8h17M9 8V5.5h6V8M10 11.5v5M14 11.5v5"/>',
    "shirt": '<path d="M8.5 3.5 4 6l-1.5 4.5 3 1.2V20.5h13v-8.8l3-1.2L20 6l-4.5-2.5c-.6 1.6-2 2.5-3.5 2.5s-2.9-.9-3.5-2.5z"/>',
    "locate": '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    "search": '<circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/>',
    "clear": '<path d="M6 6l12 12M18 6 6 18"/>',
    "nav": '<path d="M3.5 11L20.5 3.5 13 20.5l-2-7.5z"/>',
    "alert": '<path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4.5M12 17.5h.01"/>',
}


def icon(name):
    return f'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">{_ICONS[name]}</svg>'



def esc(value):
    return escape(str(value), quote=True)


def app_hash(city, stop):
    # 與 index.html 的 stopKey / history.replaceState 格式一致
    key = f"{stop[0]}|{stop[2]}|{stop[8]}"
    return "#" + quote(f"{city}~{stop[1]}~{key}", safe="")


@lru_cache(maxsize=None)
def asset(path):
    """The CDN can retain JS and CSS for hours, so each version gets a distinct URL."""
    version = hashlib.sha256((ROOT / path).read_bytes()).hexdigest()[:12]
    return f"{path}?v={version}"


def refresh_shell_assets():
    # Keep the original homepage, its translated copies and the offline cache in sync.
    pattern = r'(assets/(?:streets|map|ntpc|stickers|app|address|spring)\.(?:js|css))(?:\?v=[a-f0-9]+)?(?=")'
    for path in [ROOT / "assets/live.js", ROOT / "assets/app.js", ROOT / "index.html", ROOT / "sw.js"]:
        asset.cache_clear()
        original = path.read_text("utf-8")
        updated = re.sub(pattern, lambda m: asset(m[1]), original)
        if original != updated:
            path.write_text(updated, "utf-8")


def page(title, description, canonical, depth, body, ld, attrs="", script="assets/page.js", style=None):
    up = "../" * depth
    extra_css = f'\n<link rel="stylesheet" href="{up}{asset(style)}">' if style else ""
    address_script = f'\n<script src="{up}{asset("assets/address.js")}" defer></script>' if "data-week=" in attrs else ""
    seasonal = "data-week=" in attrs or script == "assets/today.js" or any(canonical == SITE + quote(name) + "/" for name, _ in GUIDES)
    if seasonal:
        extra_css += f'''
<link rel="stylesheet" href="{up}{asset('assets/spring.css')}">
<script src="{up}{asset('assets/spring.js')}" defer></script>'''
    metadata = json.dumps(ld, ensure_ascii=False).replace("<", "\\u003c")
    privacy = f'<a href="{up}privacy/">隱私權聲明</a>' if canonical != PRIVACY_URL else f'<a href="{up}">回到查詢</a>'
    return f"""<!DOCTYPE html>
<html lang="zh-Hant-TW">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{esc(title)}</title>
<meta name="description" content="{esc(description)}">
<link rel="canonical" href="{esc(canonical)}">
<meta name="theme-color" content="#276747">
<meta property="og:type" content="website">
<meta property="og:url" content="{esc(canonical)}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(description)}">
<meta property="og:image" content="{SITE}assets/og.png">
<meta property="og:locale" content="zh_TW">
<meta property="og:site_name" content="台北市垃圾車時間查詢">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="{up}assets/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="{up}assets/icon-180.png">
<link rel="manifest" href="{up}manifest.webmanifest">
<link rel="stylesheet" href="{up}{asset('assets/page.css')}">{extra_css}
<script type="application/ld+json">{metadata}</script>{address_script}
<script src="{up}{asset(script)}" defer></script>
</head>
<body>
<main class="wrap"{attrs}>
<nav class="top" aria-label="網站導覽"><a href="{up}"><img class="mark" src="{up}assets/icon.svg" alt="" width="30" height="30"> 台北倒垃圾</a></nav>
{season.link(up=up) if seasonal else ""}
{body}
<footer>表定時間僅供參考，實際以現場為準。颱風、節慶停收請看<a href="https://www.dep.gov.taipei/" rel="noopener">環保局公告</a>。
<div class="footer-links">{privacy}<a href="https://github.com/stwater20/tpe-trash-countdown#授權與署名" target="_blank" rel="noopener noreferrer">資料與授權</a>
<a href="{up}new-taipei/">新北倒垃圾</a><a href="https://sectools.tw/tools" target="_blank" rel="noopener noreferrer">更多 SecTools 生活工具</a></div></footer>
</main>
</body>
</html>
"""


def guide_links(depth):
    up = "../" * depth
    links = "".join(f'<a href="{up}{quote(path)}/">{label}</a>' for path, label in GUIDES)
    return f'<nav class="guide-links" aria-label="收運指南">{links}</nav>'


def breadcrumbs(items):
    return {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": name, "item": url}
            for i, (name, url) in enumerate(items)
        ],
    }


def departure(stop):
    return stop[9] if len(stop) > 9 else None


def weekdays(flags):
    days = [WD[d] for d in WEEK if flags[d] == "1"]
    return "週" + "、".join(days) if days else "不收"


def unconfirmed_schedule(stop):
    return len(stop) > 10 and stop[10] is True


def schedule_note(stop):
    """只對偏離一般時刻表的班次逐項說明，包含只收資源回收的清運點。"""
    if unconfirmed_schedule(stop):
        return ('<small>收運項目待確認。<a href="https://www.dep-trash-can.gov.taipei/tcr/" '
                'target="_blank" rel="noopener noreferrer">查看官方清運路線</a></small>')
    flags = stop[5:8]
    if all(f == REGULAR for f in flags):
        return ""
    if len(set(flags)) == 1:
        return f'<small>收運日 {weekdays(flags[0])}</small>'
    return "".join(f"<small>{name} {weekdays(flag)}</small>" for name, flag in zip(SERVICES, flags))


def schedule_text(stops):
    flags = {f for s in stops if not unconfirmed_schedule(s) for f in s[5:8]}
    if flags == {REGULAR} and not any(unconfirmed_schedule(s) for s in stops):
        return "一般垃圾、資源回收與廚餘每週一、二、四、五、六收運，週三、週日停收。"
    if REGULAR not in flags:
        return "各班收運日與收運項目請看路線欄。"
    return "一般班次每週一、二、四、五、六收運，週三、週日停收。不同的收運日與項目另列於各班路線下方。"


def stop_table(city, stops, depth):
    up = "../" * depth
    rows = []
    for i, s in enumerate(sorted(stops, key=lambda s: (s[2], s[0]))):
        key = app_hash(city, s)
        leave = f'<small>離站 <span>{esc(departure(s))}</span></small>' if departure(s) else ""
        uncertain = unconfirmed_schedule(s)
        days = "0000000 0000000 0000000" if uncertain else " ".join(s[5:8])
        row_attrs = " data-unconfirmed" if uncertain else ""
        action = "查看表定" if uncertain else "倒數＋日曆"
        # 行政區已列在頁首。小螢幕保留路名、門牌和地標，搜尋仍可輸入完整地址。
        prefix = re.match(rf"^[臺台]北市{re.escape(city)}(?=.)", s[0])
        address = esc(s[0])
        if prefix:
            address = f'<span class="city">{esc(prefix[0])}</span>{esc(s[0][prefix.end():])}'
        context = f'aria-describedby="stop{i} time{i}"'
        rows.append(
            f'<tr data-days="{esc(days)}"{row_attrs}><td class="t" id="time{i}"><span>{esc(s[2])}</span>{leave}</td>'
            f'<td id="stop{i}">{address}</td><td class="r"><span>{esc(s[1] or "其他")}</span> · <span>{esc(s[8])}</span>{schedule_note(s)}</td>'
            f'<td class="actions"><a href="{up}{key}" {context}>{action}</a><a href="{up}?map=1{key}" {context}>地圖</a></td></tr>'
        )
    return f"""<section class="timetable" aria-labelledby="table-title">
<h2 id="table-title">清運點與表定抵達時間</h2>
<p class="lead">{schedule_text(stops)}</p>
{overnight_note(stops)}
<div class="stop-search" role="search" hidden>
{icon("search")}<input type="search" id="filter" class="filter" placeholder="搜尋路名、門牌、里名或地標" aria-label="搜尋路名、門牌、里名或地標" aria-controls="stopList" enterkeyhint="search" autocomplete="off" spellcheck="false">
<button type="button" id="clearFilter" aria-label="清除搜尋" hidden>{icon("clear")}</button>
</div>
<div class="result-bar" hidden><span id="filterCount" role="status"></span><button type="button" id="jumpNext" hidden>跳至下一班 ↓</button></div>
<p id="filterEmpty" class="lead" hidden>找不到符合的班次，試試只輸入路名或里名。</p>
<div class="stop-list" id="stopList" role="region" aria-label="清運班次" tabindex="0">
<table class="stops" aria-labelledby="table-title"><thead><tr><th>抵達</th><th>清運點</th><th class="r">里別與路線</th><th aria-label="查詢"><button type="button" id="backToSearch" hidden>↑ 回到搜尋</button></th></tr></thead>
<tbody>{"".join(rows)}</tbody></table></div></section>"""


def week_summary(stops):
    """每個服務日分開統計一般垃圾、回收和廚餘。時段沿用收運日，保留 24:xx。"""
    confirmed = [s for s in stops if not unconfirmed_schedule(s)]
    result = []
    for day in range(7):
        active = [s for s in confirmed if any(flags[day] == "1" for flags in s[5:8])]
        counts = [sum(s[i][day] == "1" for s in confirmed) for i in (5, 6, 7)]
        result.append({
            "counts": counts,
            "first": min((s[2] for s in active), default=""),
            "last": max((s[2] for s in active), default=""),
            "end": max((departure(s) or s[2] for s in active), default=""),
        })
    return result


def page_attrs(stops, city, digest):
    week = json.dumps(week_summary(stops), separators=(",", ":"))
    return (f' data-week="{esc(week)}" data-count="{len(stops)}"'
            f' data-district="{esc(city)}" data-digest="{digest}"')


TODAY = '<p id="today" class="today" role="status" hidden></p>'
SECTIONS = "一二三四五六七八九"
SECTION_NAMES = str.maketrans("123456789", SECTIONS)


def primary_road(city, address):
    """只採用地址開頭的主要道路，路口另一側和地標不推測歸屬。"""
    pattern = rf"^(?:[臺台]北市)?(?:{re.escape(city)})?([一-鿿]{{1,6}}?(?:大道|路|街))(?:([1-9{SECTIONS}])段)?"
    match = re.match(pattern, address)
    if not match:
        return "", ""
    section = (match[2] or "").translate(SECTION_NAMES)
    return match[1], section + "段" if section else ""


def road_groups(city, stops):
    roads = {}
    for stop in stops:
        road, _ = primary_road(city, stop[0])
        if road:
            roads.setdefault(road, []).append(stop)
    # 跨里且有足夠多的不同地址，避免一條路只有一兩班或重複同一里的資料。
    return {road: rows for road, rows in sorted(roads.items())
            if len({s[0] for s in rows}) >= 12 and len({s[1] for s in rows if s[1]}) >= 3}


def road_links(roads, prefix=""):
    if not roads:
        return ""
    links = "".join(f'<a href="{prefix}{quote(road)}/">{esc(road)}</a>' for road in roads)
    return f'<h2>跨里道路時間表</h2><div class="roads">{links}</div>'


def cross_district_links(city, road, districts):
    links = []
    for other, sections in districts.items():
        if other == city:
            continue
        href = f"../../{quote(other)}/{quote(road)}/"
        links.append(f'<a href="{href}">{esc(other + road + sections)}</a>')
    if not links:
        return ""
    return f'<nav class="shortcuts" aria-label="其他行政區的{esc(road)}時間表">跨區查詢{"".join(links)}</nav>'


def local_examples(city, stops, road):
    """各里列路段、道路列里別。同址多班只算一次，避免班次多的站點重複加權。"""
    places = {}
    for stop in stops:
        label = stop[1] if road else "".join(primary_road(city, stop[0]))
        if label:
            places.setdefault(label, set()).add(stop[0])
    if not places:
        return ""
    examples = sorted(places, key=lambda name: (-len(places[name]), name))[:3]
    more = "等地" if len(places) > len(examples) else ""
    return f"可查{'、'.join(examples)}{more}的清運點。"


def iso_date(updated):
    return "-".join(f"{int(p):02d}" for p in re.split(r"[/-]", updated))


def source_line(updated):
    return (
        f'<p class="source">資料來源：<a href="{DATASET}" rel="noopener">臺北市資料大平臺「臺北市垃圾車點位路線資訊」</a>'
        f'（臺北市政府環境保護局提供）・<a href="https://data.gov.tw/license">政府資料開放授權條款第 1 版</a>・資料更新：{esc(updated)}・本站每週自動同步</p>'
    )


def webpage_ld(name, url, updated):
    return {
        "@context": "https://schema.org",
        "@type": "WebPage",
        "name": name,
        "url": url,
        "inLanguage": "zh-Hant-TW",
        "dateModified": iso_date(updated),
        "isBasedOn": DATASET,
    }


def timetable_ld(title, desc, url, updated, city, name=None, road=False):
    area = {"@type": "AdministrativeArea", "name": city, "containedInPlace": {"@type": "City", "name": "台北市"}}
    if name and name != "其他":
        area = {"@type": "Place" if road else "AdministrativeArea",
                "name": city + name if road else name, "containedInPlace": area}
    return {**webpage_ld(title, url, max(TAIPEI_PAGES_UPDATED, iso_date(updated))),
            "description": desc, "spatialCoverage": area}


def time_range(stops):
    times = sorted(s[2] for s in stops)
    return times[0], times[-1]


def overnight_note(stops):
    if any((departure(s) or s[2]).startswith("24:") for s in stops):
        return '<p class="source">表定時間 24:xx 指同一收運班次的隔天凌晨，例如 24:11 是隔天 00:11。</p>'
    return ""


def write_village_redirect(city, old, new):
    target = f"../{quote(new)}/"
    canonical = f"{SITE}{quote(city)}/{quote(new)}/"
    old_dir = ROOT / city / old
    old_dir.mkdir(parents=True, exist_ok=True)
    (old_dir / "index.html").write_text(f"""<!doctype html>
<html lang="zh-Hant-TW">
<head>
<meta charset="utf-8">
<meta http-equiv="refresh" content="0; url={target}">
<link rel="canonical" href="{canonical}">
<title>{esc(city)}{esc(new)}垃圾車時間</title>
</head>
<body><p>清運點資料已更新，請到<a href="{target}">{esc(city)}{esc(new)}垃圾車時間表</a>。</p></body>
</html>
""", "utf-8")


def build_local(city, city_url, name, stops, updated, related, digest, districts=None):
    """里與道路共用同一份時刻表，確保到離站、收運日和首頁深層連結一致。"""
    url = f"{city_url}{quote(name)}/"
    first, last = time_range(stops)
    places = len({s[0] for s in stops})
    count = f"{places} 個地址、{len(stops)} 班"
    road = districts is not None
    examples = local_examples(city, stops, road)
    cross_links = ""
    if road:
        cross_links = cross_district_links(city, name, districts)
        if districts[city]:
            examples = f"本區班表包含{districts[city]}，" + examples
        count = f"沿線跨 {len({s[1] for s in stops if s[1]})} 個里，共 {count}"
        cta = f'<a class="cta" href="../#filter">{icon("locate")}搜尋{esc(city)}其他清運點</a>'
    else:
        cta = f'<a class="cta" href="../../#{quote(f"{city}~{name}", safe="")}">{icon("truck")}開啟垃圾車倒數</a>'
    title = f"台北市{city}{name}垃圾車時間表｜{places} 個地址的清運時間與地圖"
    desc = (f"台北市{city}{name}垃圾車幾點到？{examples}{count}，表定 {first}～{last} 抵達。"
            "搜尋門牌，查看地圖、下一班倒數或加入日曆。")
    body = f"""<p class="crumb"><a href="../../">台北市</a> › <a href="../">{esc(city)}</a> › {esc(name)}</p>
<h1>{esc(city)}{esc(name)}垃圾車時間表</h1>
<p class="lead">{esc(examples)}{count}，表定 {esc(first)}～{esc(last)} 抵達。資料更新 {esc(updated)}</p>
{cross_links}
{TODAY}
{stop_table(city, stops, 2)}
{cta}
{guide_links(2)}
{related}
{source_line(updated)}"""
    ld = [
        breadcrumbs([("台北市垃圾車時間查詢", SITE), (city, city_url), (name, url)]),
        timetable_ld(title, desc, url, updated, city, name, road),
    ]
    out = ROOT / city / name / "index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(page(title, desc, url, 2, body, ld, page_attrs(stops, city, digest)), "utf-8")
    return url


def build_privacy():
    title = "隱私權聲明｜台北倒垃圾"
    desc = "了解定位、收藏、提醒、離線資料、地圖與廣告的運作方式，管理或清除這個瀏覽器裡的查詢設定。"
    body = (ROOT / "scripts/privacy.html").read_text("utf-8").replace("{{updated}}", PRIVACY_UPDATED)
    ld = {"@context": "https://schema.org", "@type": "WebPage", "name": title,
          "url": PRIVACY_URL, "dateModified": PRIVACY_UPDATED, "inLanguage": "zh-Hant-TW"}
    out = ROOT / "privacy/index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(page(title, desc, PRIVACY_URL, 1, body, ld, ' id="privacy"'), "utf-8")
    return PRIVACY_URL


def main():
    refresh_shell_assets()
    regional = regions.build(ROOT, SITE, asset)
    regional.update(spring_page.build(ROOT, SITE, asset))
    regional.update(album.build(ROOT, SITE, asset))
    regional.update(stickers.build(ROOT, SITE, asset))
    index = json.loads((ROOT / "data/index.json").read_text("utf-8"))
    updated = index["updated"]

    # 先清掉舊的產生頁（只刪「XX區」資料夾），避免里別異動後留下過期頁面
    for child in ROOT.iterdir():
        if child.is_dir() and DISTRICT_DIR.match(child.name):
            shutil.rmtree(child)

    # 先確定各區實際產生的道路頁。相同路段可以同時出現在兩個行政區。
    district_data, road_index = {}, {}
    for c in index["cities"]:
        city = c["name"]
        raw = (ROOT / f"data/{city}.json").read_bytes()
        digest = hashlib.sha256(raw).hexdigest()
        stops = json.loads(raw)["stops"]
        roads = road_groups(city, stops)
        district_data[city] = (stops, digest, roads)
        for road, rows in roads.items():
            sections = {primary_road(city, s[0])[1] for s in rows} - {""}
            ordered = sorted(sections, key=lambda part: SECTIONS.index(part[0]))
            road_index.setdefault(road, {})[city] = "、".join(ordered)

    urls = [SITE]
    for city, (stops, digest, roads) in district_data.items():
        villages = {}
        for s in stops:
            villages.setdefault(s[1] or "其他", []).append(s)
        city_url = f"{SITE}{quote(city)}/"
        urls.append(city_url)
        names = sorted(villages)

        for v in names:
            nearby = [r for r, rows in roads.items() if any(s[1] == v for s in rows)]
            others = "".join(f'<a href="../{quote(o)}/">{esc(o)}</a>' for o in names if o != v)
            related = road_links(nearby, "../") + f'<h2>{esc(city)}其他里</h2><div class="links">{others}</div>'
            urls.append(build_local(city, city_url, v, villages[v], updated, related, digest))

        for road, rows in roads.items():
            along = sorted({s[1] or "其他" for s in rows})
            links = "".join(f'<a href="../{quote(v)}/">{esc(v)}</a>' for v in along)
            related = f'<h2>{esc(road)}沿線各里時間表</h2><div class="links">{links}</div>'
            urls.append(build_local(city, city_url, road, rows, updated, related, digest, districts=road_index[road]))

        # ---- 行政區頁 ----
        first, last = time_range(stops)
        title = f"台北市{city}垃圾車時間查詢｜{len(names)} 個里、{len(stops)} 班清運路線與地圖"
        desc = (f"台北市{city}垃圾車幾點到？搜尋路名、門牌或里名，查詢 {len(names)} 個里、{len(stops)} 班垃圾車"
                f"的表定抵達時間（{first}～{last}）、清運點地圖、下一班倒數和日曆提醒。")
        village_links = "".join(f'<a href="{quote(v)}/">{esc(v)}<span>{len(villages[v])} 班</span></a>' for v in names)
        body = f"""<p class="crumb"><a href="../">台北市</a> › {esc(city)}</p>
<h1>{esc(city)}垃圾車時間查詢</h1>
<p class="lead">{len(names)} 個里、{len(stops)} 班垃圾車，表定 {esc(first)}～{esc(last)} 抵達。資料更新 {esc(updated)}</p>
{TODAY}
<nav class="shortcuts" aria-label="依地點瀏覽"><a href="#villages">選擇里別 ↓</a><a href="../#{quote(city, safe='')}">{icon("locate")}定位找附近清運點</a></nav>
{stop_table(city, stops, 1)}
{guide_links(1)}
{road_links(roads)}
<h2 id="villages-title">選擇里別</h2>
<div class="links" id="villages">{village_links}</div>
{source_line(updated)}
<h2>其他行政區</h2>
<div class="links">{"".join(f'<a href="../{quote(o["name"])}/">{esc(o["name"])}</a>' for o in index["cities"] if o["name"] != city)}</div>"""
        faq = {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
                {
                    "@type": "Question",
                    "name": f"{city}垃圾車幾點來？",
                    "acceptedAnswer": {
                        "@type": "Answer",
                        "text": f"{city}共 {len(stops)} 班垃圾車，表定抵達時間介於 {first} 到 {last}，可依路名、門牌或里名查詢。",
                    },
                },
                {
                    "@type": "Question",
                    "name": f"{city}垃圾車哪幾天停收？",
                    "acceptedAnswer": {"@type": "Answer", "text": schedule_text(stops)},
                },
            ],
        }
        ld = [breadcrumbs([("台北市垃圾車時間查詢", SITE), (city, city_url)]), faq,
              timetable_ld(title, desc, city_url, updated, city)]
        (ROOT / city / "index.html").write_text(page(title, desc, city_url, 1, body, ld, page_attrs(stops, city, digest)), "utf-8")
        for old, new in VILLAGE_REDIRECTS.get(city, {}).items():
            if old not in villages and new in villages:
                write_village_redirect(city, old, new)

    timetable_urls = set(urls[1:])
    today_url = build_today(index, updated)
    urls.append(today_url)
    guide_urls = build_guides(ROOT, SITE, page, updated, asset)
    urls.extend(guide_urls)
    bins_url = build_bins()
    if bins_url:
        urls.append(bins_url)
    clothes_url = build_clothes()
    if clothes_url:
        urls.append(clothes_url)
    languages = build_lang_pages()
    urls.extend(languages)
    urls.append(build_privacy())
    urls.extend(regional)

    lastmod = iso_date(updated)
    sitemap = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for u in urls:
        # 清潔箱、舊衣回收箱的上游資料與垃圾車不同步。
        stamp = iso_date(json.loads((ROOT / "data/bins.json").read_text("utf-8"))["updated"]) if u == bins_url else lastmod
        if u in timetable_urls:
            stamp = max(stamp, TAIPEI_PAGES_UPDATED)
        if u == clothes_url:
            stamp = max(CLOTHES_PUBLISHED, iso_date(json.loads((ROOT / "data/clothes.json").read_bytes())["updated"]))
        if u == today_url or u in guide_urls:
            stamp = max(stamp, TODAY_UPDATED)
        if u == SITE or u in languages:
            stamp = max(stamp, regions.LOOKUP_UPDATED)
        if u == PRIVACY_URL:
            stamp = PRIVACY_UPDATED
        if u in regional:
            stamp = regional[u]
        sitemap.append(f"  <url><loc>{esc(u)}</loc><lastmod>{stamp}</lastmod></url>")
    sitemap.append("</urlset>")
    (ROOT / "sitemap.xml").write_text("\n".join(sitemap) + "\n", "utf-8")
    print(f"built {len(urls) - 1} pages")


def build_today(index, updated):
    """Generate daily service windows from verified items, separately for every district."""
    all_stops, per_city = [], []
    digests = {}
    for c in index["cities"]:
        raw = (ROOT / f"data/{c['name']}.json").read_bytes()
        digests[c["name"]] = hashlib.sha256(raw).hexdigest()
        stops = json.loads(raw)["stops"]
        all_stops.extend(stops)
        per_city.append((c["name"], stops))
    week = week_summary(all_stops)
    plans = {"": week, **{name: week_summary(stops) for name, stops in per_city}}
    options = "".join(f'<option>{esc(name)}</option>' for name, _ in per_city)
    rows = []
    for d in WEEK:
        counts = week[d]["counts"]
        # 直接列出服務班次數，少數例外不會掩蓋大多數班次的例行停收。
        g, rc, food = (f"{n:,} 班" if n else "停收" for n in counts)
        if counts[1] and d in (1, 2, 4, 5, 6):
            rc += " · 平面類" if d in (1, 5) else " · 立體類"
        cls = "" if any(counts) else ' class="off"'
        rows.append(f'<tr data-wd="{d}"{cls}><th>週{WD[d]}</th><td>{g}</td><td>{food}</td><td>{rc}</td></tr>')
    city_rows = "".join(
        f'<tr><td><a href="../{quote(name)}/">{esc(name)}</a></td><td>{len(stops)}</td><td class="t">{esc(time_range(stops)[0])}～{esc(time_range(stops)[1])}</td></tr>'
        for name, stops in per_city
    )
    url = f"{SITE}{quote(TODAY_DIR)}/"
    title = "台北市今天有垃圾車嗎？收運時間、回收分類與停收日"
    regular = "台北市垃圾車每週三、週日例行停收，週一、二、四、五、六收運。"
    desc = regular + "選擇行政區，查今天和明天的表定時間、資源回收種類，以及停收日可用的限時收受點。"
    recycling = "例行資源回收每週一、五收平面類，週二、四、六收立體類。"
    body = f"""<p class="crumb"><a href="../">台北市</a> › 今天有垃圾車嗎</p>
<h1>台北市今天有垃圾車嗎？</h1>
<p class="lead">{regular}</p>
<section id="dayPlan" aria-label="今天與明天的班表" data-nosnippet hidden>
  <div class="area-choice">
    <label for="area">查詢範圍</label>
    <select id="area"><option value="">台北市全區</option>{options}</select>
  </div>
  <div id="today" role="status" aria-atomic="true">
    <div class="answer">
      <div>{icon("calendar")}<span id="dateLabel"></span></div>
      <h2 id="serviceState"></h2>
      <p id="serviceHours"></p>
      {trucks.hero("")}
    </div>
    <p id="materials"></p>
    <p id="overnight" hidden></p>
  </div>
  <p id="tomorrow" role="status"><span id="nextDay"></span> <span id="nextHours"></span> <span id="nextItems"></span></p>
</section>
<div id="unavailable" class="warn" data-nosnippet hidden>暫時無法核對最新班表。下方僅列例行週表，出門前請查<a href="https://www.dep-trash-can.gov.taipei/tcr/" rel="noopener">環保局清運路線</a>。</div>
<p class="lead">各站的時間與收運項目不同。春節、颱風與臨時調整請查<a href="https://www.dep.gov.taipei/" rel="noopener">環保局公告</a>。</p>
<nav class="find-stop" aria-label="查看清運點">
  <a id="timetable" href="../">{icon("truck")}<span>查我家垃圾車時間</span></a>
  <a id="areaMap" href="../?map=1">{icon("locate")}清運點地圖</a>
</nav>
<section id="dropoff" tabindex="-1">
  <h2>停收日或錯過垃圾車怎麼辦？</h2>
  <p>台北市各區設有限時收受點。先確認開放時間和收受項目，再帶垃圾或回收物前往。</p>
  <a href="https://www.dep.gov.taipei/News.aspx?n=00CB5204D6AA86C0&amp;sms=1F1277311DE8F7A5" rel="noopener">查環保局限時收受點與開放時間</a>
</section>
{guide_links(1)}
<h2>台北市一週收運表</h2>
<p class="lead">{recycling}數字為各類別的表定清運班次，同一班車可收多種項目。</p>
<table class="week"><thead><tr><th>星期</th><th>一般垃圾</th><th>廚餘</th><th>資源回收</th></tr></thead><tbody>{"".join(rows)}</tbody></table>
<h2>各區全週表定收運時間</h2>
{overnight_note(all_stops)}
<table><thead><tr><th>行政區</th><th>班次</th><th>表定抵達</th></tr></thead><tbody>{city_rows}</tbody></table>
{source_line(updated)}"""
    faq = {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": [
            {"@type": "Question", "name": "台北市今天有垃圾車嗎？",
             "acceptedAnswer": {"@type": "Answer", "text": regular + "各站的時間與收運項目不同。"}},
            {"@type": "Question", "name": "台北市資源回收哪天收什麼？",
             "acceptedAnswer": {"@type": "Answer", "text": recycling}},
            {"@type": "Question", "name": "颱風天或連假台北市有垃圾車嗎？",
             "acceptedAnswer": {"@type": "Answer", "text": "颱風、春節、國定假日等特殊情況可能調整收運，請以臺北市政府環境保護局公告為準。"}},
        ],
    }
    ld = [breadcrumbs([("台北市垃圾車時間查詢", SITE), ("今天有垃圾車嗎", url)]), faq,
          {**webpage_ld(title, url, max(iso_date(updated), TODAY_UPDATED)), "description": desc}]
    out = ROOT / TODAY_DIR / "index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    attrs = ' id="daily" data-plans="' + esc(json.dumps(plans, ensure_ascii=False, separators=(",", ":"))) + '"'
    attrs += ' data-digests="' + esc(json.dumps(digests, ensure_ascii=False)) + '"'
    out.write_text(page(title, desc, url, 1, body, ld, attrs, script="assets/today.js", style="assets/today.css"), "utf-8")
    return url


def build_bins():
    """「行人專用清潔箱」：臺北市環保局資料，每筆的座標寫在列上，定位找最近的由 assets/bins.js 在本機計算。"""
    src = ROOT / "data/bins.json"
    if not src.exists():
        return None
    data = json.loads(src.read_text("utf-8"))
    bins, venues, updated = data["bins"], data["venues"], data["updated"]
    url = f"{SITE}{quote(BINS_DIR)}/"
    order = ["中正區", "大同區", "中山區", "松山區", "大安區", "萬華區", "信義區", "士林區", "北投區", "內湖區", "南港區", "文山區"]
    by_d = {}
    for b in bins:
        by_d.setdefault(b[0], []).append(b)
    missing = [d for d in order if d not in by_d]
    maps = lambda lon, lat: f"https://www.google.com/maps/dir/?api=1&amp;destination={lat},{lon}&amp;travelmode=walking"

    def row(b, kind):
        extra = f'<td class="r">{esc(b[4])}</td>' if kind == "venue" else ""
        return (f'<tr data-d="{esc(b[0])}" data-lon="{b[2]}" data-lat="{b[3]}" data-k="{kind}">'
                f'<td>{esc(b[1])}</td>{extra}<td><a href="{maps(b[2], b[3])}" rel="noopener" target="_blank">導航</a></td></tr>')

    sections = "".join(
        f'<section class="bin-district" data-d="{esc(d)}"><h3>{esc(d)}<span>{len(by_d[d])} 個</span></h3>'
        f'<table class="bins"><thead><tr><th>位置</th><th>地圖</th></tr></thead><tbody>{"".join(row(b, "bin") for b in by_d[d])}</tbody></table></section>'
        for d in order if d in by_d)
    venue_rows = "".join(row(v, "venue") for v in sorted(venues, key=lambda v: (order.index(v[0]) if v[0] in order else 99, v[1])))
    options = "".join(f'<option value="{esc(d)}">{esc(d)}（{len(by_d[d])}）</option>' for d in order if d in by_d)
    venue_total = sum(int(re.sub(r"\D", "", v[4]) or 0) for v in venues)
    first_date = updated
    title = f"台北市行人專用清潔箱位置｜路邊垃圾桶在哪？{len(bins)} 個清潔箱地圖查詢"
    desc = (f"台北市路邊垃圾桶在哪？臺北市環保局公開的 {len(bins)} 個行人專用清潔箱位置，加上捷運站、公園等 {len(venues)} 個場域自設清潔箱，"
            f"按定位找最近的並一鍵導航。清潔箱只能丟隨手小垃圾，家用垃圾請交垃圾車。資料更新：{first_date}。")
    missing_note = f"<p class=\"lead\">目前官方資料沒有{'、'.join(missing)}的行人專用清潔箱位置。</p>" if missing else ""
    body = f"""<p class="crumb"><a href="../">台北市</a> › 行人專用清潔箱</p>
<h1>台北市行人專用清潔箱在哪？</h1>
<p class="lead">全市 {len(bins)} 個行人專用清潔箱（路邊垃圾桶），加上捷運站、公園、商圈等 {len(venues)} 個地點自行設置的清潔箱。按定位找最近的，一鍵步行導航。資料更新：{esc(updated)}</p>
<div class="warn" role="note">{icon("alert")}<div><b>清潔箱只能丟隨手小垃圾</b>，例如飲料杯、面紙、包裝紙。家用垃圾、垃圾袋請交給垃圾車，丟進清潔箱依規定可處新臺幣 6,000 元罰鍰。<br><a href="../">錯過垃圾車？查附近清運點的下一班</a></div></div>
<div class="bin-tool" id="binTool">
<button type="button" class="cta" id="binGeo">{icon("locate")}找離我最近的清潔箱</button>
<p id="binStatus" class="lead" role="status"></p>
<ol id="binNearest" class="bin-nearest" hidden></ol>
</div>
<h2>{icon("bin")}依行政區查看</h2>
<div class="bin-filters"><select id="binDistrict" aria-label="行政區"><option value="">全部行政區（{len(bins)}）</option>{options}</select>
<input type="search" id="binFilter" class="filter" placeholder="篩選路名或地標，例如：捷運、公車站、忠孝東路" aria-label="篩選路名或地標"></div>
<p id="binEmpty" class="lead" hidden>沒有符合的清潔箱，試試只輸入路名。</p>
{missing_note}
{sections}
<h2>景點、商圈、捷運站周邊（場域自行設置）</h2>
<p class="lead">以下 {len(venues)} 個地點由各場域自行設置清潔箱，共約 {venue_total} 處，位置為該地點的大致座標。</p>
<table class="bins venues"><thead><tr><th>地點</th><th class="r">數量</th><th>地圖</th></tr></thead><tbody>{venue_rows}</tbody></table>
<h2>常見問題</h2>
<div class="rules">
<div><b>可以把家裡的垃圾丟進清潔箱嗎？</b>不行。清潔箱只給路人丟隨手的小垃圾，家用垃圾請交給垃圾車，違者依規定可處罰鍰。</div>
<div><b>錯過垃圾車怎麼辦？</b>附近常有其他清運點較晚才到，可以回到<a href="../">台北倒垃圾</a>按定位，看看附近還有哪一班。</div>
<div><b>資料多久更新？</b>本頁每月自動同步臺北市環保局的開放資料；官方資料最後更新為 {esc(updated)}。</div>
</div>
<p class="source">資料來源：<a href="{BINS_DATASET}" rel="noopener">政府資料開放平臺「臺北市行人專用清潔箱」</a>（臺北市政府環境保護局提供）・<a href="https://data.gov.tw/license">政府資料開放授權條款第 1 版</a>・資料更新：{esc(updated)}・本站每月自動同步</p>
<script src="../{asset('assets/bins.js')}" defer></script>"""
    faq = {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": [
            {"@type": "Question", "name": "台北市路邊垃圾桶（行人專用清潔箱）在哪裡？",
             "acceptedAnswer": {"@type": "Answer", "text": f"臺北市環保局公開 {len(bins)} 個行人專用清潔箱位置，另有 {len(venues)} 個捷運站、公園、商圈等場域自行設置清潔箱，本頁可依行政區查看或定位找最近的。"}},
            {"@type": "Question", "name": "可以把家裡的垃圾丟進清潔箱嗎？",
             "acceptedAnswer": {"@type": "Answer", "text": "不行。清潔箱只能丟隨手小垃圾，家用垃圾請交給垃圾車，丟進清潔箱依規定可處新臺幣 6,000 元罰鍰。"}},
        ],
    }
    ld = [breadcrumbs([("台北市垃圾車時間查詢", SITE), ("行人專用清潔箱", url)]), faq,
          {**webpage_ld(title, url, updated), "isBasedOn": BINS_DATASET}]
    out = ROOT / BINS_DIR / "index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(page(title, desc, url, 1, body, ld), "utf-8")
    return url


def build_clothes():
    """「舊衣回收箱」：臺北市環保局核准社會福利團體（機構）設置的舊衣回收據點。
    座標寫在列上，定位找最近的由 assets/bins.js 在本機計算；官方座標錯誤的據點不參與「找最近的」，導航改用地址搜尋。"""
    src = ROOT / "data/clothes.json"
    if not src.exists():
        return None
    data = json.loads(src.read_text("utf-8"))
    spots, updated = data["spots"], data["updated"]
    url = f"{SITE}{quote(CLOTHES_DIR)}/"
    order = ["中正區", "大同區", "中山區", "松山區", "大安區", "萬華區", "信義區", "士林區", "北投區", "內湖區", "南港區", "文山區"]
    by_d = {}
    for s in spots:
        by_d.setdefault(s[0], []).append(s)
    missing = [d for d in order if d not in by_d]

    def nav(s):
        if s[5] is not None:
            return f"https://www.google.com/maps/dir/?api=1&amp;destination={s[6]},{s[5]}&amp;travelmode=walking"
        return "https://www.google.com/maps/search/?api=1&amp;query=" + quote(f"臺北市{s[0]}{s[2]}")

    def row(s):
        district, village, address, group, phone = s[:5]
        where = f' data-lon="{s[5]}" data-lat="{s[6]}"' if s[5] is not None else ""
        tel = re.sub(r"[^\d#]", "", phone)
        phone_html = f'<a href="tel:{tel}">{esc(phone)}</a>' if tel else esc(phone)
        return (f'<tr data-k="bin" data-d="{esc(district)}"{where} data-name="{esc(address)}" data-sub="{esc(group)}">'
                f'<td>{esc(address)}<small>{esc(village)}</small></td>'
                f'<td class="r">{esc(group)}<small>{phone_html}</small></td>'
                f'<td><a href="{nav(s)}" rel="noopener" target="_blank">導航</a></td></tr>')

    sections = "".join(
        f'<section class="bin-district" data-d="{esc(d)}"><h3>{esc(d)}<span>{len(by_d[d])} 處</span></h3>'
        f'<table class="bins clothes"><thead><tr><th>位置</th><th class="r">設置團體</th><th>地圖</th></tr></thead>'
        f'<tbody>{"".join(row(s) for s in by_d[d])}</tbody></table></section>'
        for d in order if d in by_d)
    options = "".join(f'<option value="{esc(d)}">{esc(d)}（{len(by_d[d])}）</option>' for d in order if d in by_d)
    groups = len({s[3] for s in spots if s[3]})
    title = f"台北市舊衣回收箱位置｜{len(spots):,} 處舊衣回收據點地圖查詢"
    desc = (f"台北市舊衣回收箱在哪？臺北市環保局核准 {groups} 個社會福利團體（機構）設置的 {len(spots):,} 處舊衣回收據點，"
            f"依行政區、路名查詢或定位找最近的，一鍵導航。資料更新：{updated}。")
    missing_note = f"<p class=\"lead\">目前官方資料沒有{'、'.join(missing)}的舊衣回收據點。</p>" if missing else ""
    body = f"""<p class="crumb"><a href="../">台北市</a> › 舊衣回收箱</p>
<h1>台北市舊衣回收箱在哪？</h1>
<p class="lead">臺北市環保局核准 {groups} 個社會福利團體（機構）設置的 {len(spots):,} 處舊衣回收據點。按定位找最近的，一鍵步行導航。資料更新：{esc(updated)}</p>
<div class="warn tip" role="note">{icon("shirt")}<div><b>把衣物裝袋放進箱內</b>，箱子滿了請改投附近其他據點，或聯絡清單上的設置團體，不要堆在箱外。<br>舊衣也可以在<b>週一、五</b>交給資源回收車（平面類）。<a href="../">查附近回收車的下一班</a></div></div>
<div class="bin-tool" id="binTool" data-noun="舊衣回收箱">
<button type="button" class="cta" id="binGeo">{icon("locate")}找離我最近的舊衣回收箱</button>
<p id="binStatus" class="lead" role="status"></p>
<ol id="binNearest" class="bin-nearest" hidden></ol>
</div>
<h2>{icon("shirt")}依行政區查看</h2>
<div class="bin-filters"><select id="binDistrict" aria-label="行政區"><option value="">全部行政區（{len(spots):,}）</option>{options}</select>
<input type="search" id="binFilter" class="filter" placeholder="篩選路名、里名或團體，例如：忠孝東路、福德里" aria-label="篩選路名、里名或團體"></div>
<p id="binEmpty" class="lead" hidden>沒有符合的據點，試試只輸入路名。</p>
{missing_note}
{sections}
<h2>常見問題</h2>
<div class="rules">
<div><b>舊衣回收箱是誰設的？</b>清單上的回收箱由臺北市環保局核准的社會福利團體（機構）設置，每一筆都列出團體名稱與電話。</div>
<div><b>回收箱滿了怎麼辦？</b>請改投附近其他據點，或打電話給設置團體；舊衣也可以在週一、五交給資源回收車。</div>
<div><b>資料多久更新？</b>本頁每月自動同步臺北市環保局的開放資料；官方資料最後更新為 {esc(updated)}。</div>
</div>
<p class="source">資料來源：<a href="{CLOTHES_DATASET}" rel="noopener">政府資料開放平臺「臺北市社會福利團體(機構)設置舊衣回收設施據點」</a>（臺北市政府環境保護局提供）・<a href="https://data.gov.tw/license">政府資料開放授權條款第 1 版</a>・資料更新：{esc(updated)}・本站每月自動同步</p>
<script src="../{asset('assets/bins.js')}" defer></script>"""
    faq = {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": [
            {"@type": "Question", "name": "台北市舊衣回收箱在哪裡？",
             "acceptedAnswer": {"@type": "Answer", "text": f"臺北市環保局核准社會福利團體（機構）設置 {len(spots):,} 處舊衣回收據點，本頁可依行政區、路名查看或定位找最近的。"}},
            {"@type": "Question", "name": "舊衣回收箱滿了怎麼辦？",
             "acceptedAnswer": {"@type": "Answer", "text": "請改投附近其他據點，或聯絡設置團體；舊衣也可以在週一、五交給資源回收車（平面類）。"}},
        ],
    }
    ld = [breadcrumbs([("台北市垃圾車時間查詢", SITE), ("舊衣回收箱", url)]), faq,
          {**webpage_ld(title, url, updated), "isBasedOn": CLOTHES_DATASET}]
    out = ROOT / CLOTHES_DIR / "index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(page(title, desc, url, 1, body, ld), "utf-8")
    return url


def build_lang_pages():
    """由 index.html 產生 /en/ /vi/ /id/：靜態文字在此翻譯（利於搜尋引擎），動態文字由內嵌字典經 t() 翻譯。"""
    i18n = json.loads((ROOT / "scripts/i18n.json").read_text("utf-8"))
    src = (ROOT / "index.html").read_text("utf-8")
    src = regions.strip_menu(src)
    norm = lambda s: re.sub(r"\s+", " ", s).strip()
    script_at = src.index('<script src="assets/address.js')
    app = (ROOT / "assets/app.js").read_text("utf-8")
    # 每個 t("...") 都要有翻譯，缺一個就讓建置失敗
    js_keys = {json.loads('"' + k + '"') for k in re.findall(r'\bt\("((?:[^"\\]|\\.)*)"', app)}
    dynamic = [m.group(0) for m in re.finditer(r'(?<![\w.])t\((?!"|zh,)[^)]{0,40}', app)]
    if dynamic:
        raise SystemExit(f"t() must be called with a string literal so its key can be checked: {dynamic}")
    urls = []
    for lang, meta in i18n["meta"].items():
        d = i18n["strings"][lang]
        missing = sorted(k for k in js_keys if k not in d)
        if missing:
            raise SystemExit(f"[{lang}] missing translations: {missing}")

        def tr(key):
            k = norm(key)
            if k not in d:
                raise SystemExit(f"[{lang}] missing translation: {k!r}")
            return d[k]

        head, body, script = src[:src.index("<body>")], src[src.index("<body>"):script_at], src[script_at:]
        if lang == "en":
            body = body.replace("https://sectools.tw/support", "https://sectools.tw/en/support")
        url = f"{SITE}{lang}/"
        head = head.replace('<html lang="zh-Hant-TW">', f'<html lang="{meta["html_lang"]}">', 1)
        head = head.replace('<meta charset="UTF-8">', '<meta charset="UTF-8">\n<base href="../">', 1)
        head = re.sub(r"<title>.*?</title>", lambda m: f"<title>{esc(meta['title'])}</title>", head, count=1, flags=re.S)
        for attr, value in [('name="description"', meta["description"]), ('property="og:title"', meta["title"]),
                            ('property="og:description"', meta["description"]), ('name="twitter:title"', meta["title"]),
                            ('name="twitter:description"', meta["description"]), ('property="og:locale"', meta["og_locale"]),
                            ('property="og:site_name"', d["台北倒垃圾"]),
                            ('property="og:url"', url), ('property="og:image:alt"', meta["title"]),
                            ('name="apple-mobile-web-app-title"', d["台北倒垃圾"])]:
            head = re.sub(rf'(<meta {attr} content=")[^"]*(")', lambda m: m.group(1) + esc(value) + m.group(2), head)
        head = head.replace(f'<link rel="canonical" href="{SITE}">', f'<link rel="canonical" href="{url}">', 1)
        def localize_app(match):
            app_data = json.loads(match[1])
            if app_data.get("@type") != "WebApplication":
                return match[0]
            app_data.update(name=d["台北倒垃圾"], alternateName=meta["title"].split(" | ")[0],
                            url=url, inLanguage=meta["html_lang"], description=meta["description"])
            data = json.dumps(app_data, ensure_ascii=False, indent=2).replace("<", "\\u003c")
            return f'<script type="application/ld+json">\n{data}\n</script>'

        head = re.sub(r'<script type="application/ld\+json">(.*?)</script>', localize_app, head, flags=re.S)

        body = re.sub(r'(<(\w+)[^>]*?\sdata-i18n[^>]*>)(.*?)(</\2>)', lambda m: m.group(1) + tr(m.group(3)) + m.group(4), body, flags=re.S)
        body = re.sub(r'((?:placeholder|aria-label|title)=")([^"]*[\u4e00-\u9fff][^"]*)(")', lambda m: m.group(1) + esc(tr(m.group(2))) + m.group(3), body)
        body = re.sub(r'<a href="([^"/]+區)/">\1</a>', lambda m: f'<a href="{m.group(1)}/">{ROMAN.get(m.group(1), "")} {m.group(1)}</a>', body)
        body = body.replace('class="on" aria-current="page">中文', '>中文', 1)
        body = body.replace(f'href="{lang}/" lang="{lang}" hreflang="{lang}">', f'href="{lang}/" lang="{lang}" hreflang="{lang}" class="on" aria-current="page">', 1)
        # 殘留中文檢查：只允許地名、官方資料集名稱、語言切換與搜尋範例
        visible = re.sub(r"<svg.*?</svg>|<[^>]+>", " ", body, flags=re.S)
        allowed = ["臺北市資料大平臺「臺北市垃圾車點位路線資訊」", "中文", "中山北路", "公園", "市場", "復興南路", "里"] + list(ROMAN)
        for word in allowed:
            visible = visible.replace(word, "")
        leftover = re.findall(r"[\u4e00-\u9fff]+", visible)
        if leftover:
            raise SystemExit(f"[{lang}] untranslated text: {leftover[:10]}")

        dictionary = json.dumps({lang: d}, ensure_ascii=False).replace("</", "<\\/")
        script = f"<script>window.I18N_DICT={dictionary};</script>\n" + script
        out = ROOT / lang / "index.html"
        out.parent.mkdir(parents=True, exist_ok=True)
        body = regions.with_menu(body, ROOT, "", lang)
        out.write_text(head + body + script, "utf-8")
        urls.append(url)
    return urls


if __name__ == "__main__":
    main()

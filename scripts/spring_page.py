"""Static holiday guide with a progressively enhanced New Taipei station finder."""
from datetime import date
from html import escape
import json
from urllib.parse import quote

import trucks


UPDATED = "2027-01-02"
TAIPEI = "https://www.gov.taipei/News_Content.aspx?n=D0042A87C2F0270A&s=08DEF80AEA1B5B6D&sms=78D644F2755ACCAA"
NTPC = "https://crd-rubbish.epd.ntpc.gov.tw/dispPageBox/Ntpcepd/NtpCp.aspx?dbid=5111179310&ddsPageID=NTPEPD"
TAICHUNG = "https://cleaner.epb.taichung.gov.tw/schedule.aspx"

DATES = {3: "週三", 4: "小年夜", 5: "除夕", 6: "初一", 7: "初二", 8: "初三", 9: "初四", 10: "初五", 11: "初六"}
# Only city-wide changes announced for regular household waste. Do not infer
# pickup times for a stop or a city that has not published a special roster.
CITIES = {
    "taipei": ("台北市", TAIPEI, "../", [
        (3, 4, "加班收運", "一般垃圾、廚餘和各類資源回收物都收。", ""),
        (5, 5, "中午起零星加收", "夜間照常收運。", ""),
        (6, 8, "連續 3 天停收", "", "off"),
        (9, 9, "恢復收運", "", ""),
        (10, 10, "週三停收", "", "off"),
        (11, 11, "正常收運", "大型廢棄物也從這天恢復收運。", ""),
    ]),
    "new-taipei": ("新北市", NTPC, "../new-taipei/", [
        (3, 3, "週三加班收運", "", ""),
        (4, 4, "正常收運", "", ""),
        (5, 5, "提早到上午開始收", "傍晚 6 點結束，請別等到晚上。", "early"),
        (6, 8, "沿線停收 3 天", "可在開放時段前往下方定點。", "off"),
        (9, 9, "恢復收運", "", ""),
    ]),
    "taichung": ("台中市", TAICHUNG, "../taichung/", [
        (6, 6, "改為定時定點收運", "當天不沿街收垃圾。", "early"),
        (8, 8, "改為定時定點收運", "請依國定假日班表前往。", "early"),
    ]),
}


def icon(name):
    shape = {
        "search": '<circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/>',
        "map": '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zm6-3v15m6-12v15"/>',
        "pin": '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.6"/>',
        "calendar": '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4m8-4v4M3 10h18m-13 5h3"/>',
    }[name]
    return f'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">{shape}</svg>'


def external(url, label):
    return f'<a href="{escape(url)}" target="_blank" rel="noopener noreferrer">{label}</a>'


def city_schedule(slug):
    name, url, usual, days = CITIES[slug]
    rows = []
    for first, last, headline, note, tone in days:
        dates = f"2/{first}" if first == last else f"2/{first}–2/{last}"
        lunar = {(3, 4): "週三、週四", (6, 8): "初一至初三"}.get((first, last), DATES[first])
        extra = f"<p>{note}</p>" if note else ""
        rows.append(f'<li class="{tone}" data-first="{first}" data-last="{last}">'
                    f'<div class="dates">{dates}<small>{lunar}</small></div>'
                    f'<div><strong>{headline}</strong>{extra}</div></li>')
    hint = {
        "taipei": "大型廢棄物於 2/4 至 2/10 暫停收運。",
        "new-taipei": '除夕夜至初三可利用定點。<a href="#stations">查地址與時間</a>',
        "taichung": "目前僅列市府已公布的國定假日定點收運日。其他日期請再確認環保局公告。",
    }[slug]
    source = "查國定假日定點班表" if slug == "taichung" else "市府春節公告"
    return f"""<article id="{slug}" class="schedule">
<h2>{name}春節垃圾車收運時間</h2>
<ul>{''.join(rows)}</ul>
<p class="city-note">{hint}</p>
<div class="city-links">{external(url, source)}<a href="{usual}">查{name}平日班表</a></div>
</article>"""


def times(hours):
    """Coalesce consecutive days only when all intervals match."""
    groups = []
    for key, intervals in sorted(hours.items()):
        day = date.fromisoformat(key)
        if day.year != 2027 or day.month != 2 or day.day not in range(4, 10):
            raise ValueError(f"Unexpected holiday date {day}")
        if not intervals:
            continue
        if groups and groups[-1][1] + 1 == day.day and groups[-1][2] == intervals:
            groups[-1][1] = day.day
        else:
            groups.append([day.day, day.day, intervals])
    content = []
    for first, last, intervals in groups:
        label = f"2/{first}" if first == last else f"2/{first}–{last}"
        spans = "".join(f"<span>{escape(value)}</span>" for value in intervals)
        content.append(f'<div data-first="{first}" data-last="{last}"><dt>{label}</dt><dd>{spans}</dd></div>')
    return "<dl>" + "".join(content) + "</dl>"


def station(item):
    area, name, address = item["area"], item["name"], item["address"]
    if not name:
        name = address
    line = f"<p>{escape(address)}</p>" if address and name != address else ""
    note = f'<p class="station-note">{escape(item["note"])}</p>' if item.get("note") else ""
    query = address or name
    if not query.startswith(("新北市", area)):
        query = area + query
    if not query.startswith("新北市"):
        query = "新北市" + query
    lat, lon = item.get("lat"), item.get("lon")
    coords = ""
    if lat is not None and lon is not None:
        if not (24.5 < lat < 25.5 and 120.9 < lon < 122.1):
            raise ValueError("Invalid New Taipei station location")
        coords = f' data-lat="{lat}" data-lon="{lon}"'
    action = external("https://www.google.com/maps/search/?api=1&query=" + quote(query), icon("pin") + "查地址")
    return f"""<li class="station" data-area="{escape(area)}"{coords}>
<div class="station-name"><small>{escape(area)}</small><h3>{escape(name)}</h3>{line}</div>
{times(item["hours"])}{action}{note}</li>"""


def station_finder(root, asset):
    path = root / "data/ntpc-spring-2027.json"
    data = json.loads(path.read_bytes()) if path.is_file() else {}
    sites = data.get("sites", [])
    if not sites:
        return f'<p class="warn">請至{external(NTPC, "新北市春節公告")}，下載附件 2 查詢地址與開放時間。</p>'
    areas = list(dict.fromkeys(item["area"] for item in sites))
    options = "".join(f"<option>{escape(area)}</option>" for area in areas)
    dates = "".join(f'<option value="{d}">2/{d} {DATES[d]}</option>' for d in range(4, 10))
    locations = "\n".join(station(row) for row in sites)
    pdf = external(data["attachment"], "下載定點時刻表（PDF）") if data.get("attachment") else "請見附件 2"
    return f"""<p class="station-guide">請用新北市專用垃圾袋。各站時間不同，出門前先選日期和行政區。</p>
<p class="station-source">市府公告 73 處。依附件逐日核對、合併同址時段後，可查 {len(areas)} 區、{len(sites)} 個地點。</p>
<p class="station-source">{external(NTPC, "市府公告")} · {pdf}</p>
<div id="stationFinder" data-streets="../{asset('assets/streets.js')}">
  <form id="stationFilters" hidden>
    <label>行政區<select id="stationArea"><option value="">全部行政區</option>{options}</select></label>
    <label>日期<select id="stationDate"><option value="">全部日期</option>{dates}</select></label>
    <label>想去的時間<input type="time" id="stationTime" step="60"></label>
    <label>搜尋地點<span class="station-query">{icon("search")}<input id="stationSearch" type="search" placeholder="路名或地標" aria-label="搜尋新北定點的路名、門牌或地標" autocomplete="off"></span></label>
    <div class="station-tools">
      <output id="stationCount" role="status"></output>
      <button type="reset" id="stationReset">清除條件</button>
      <button type="button" id="stationToggle" aria-controls="stationPanel" aria-expanded="false" hidden>{icon("map")}<span>看地圖</span></button>
    </div>
  </form>
  <div id="stationPanel" hidden>
    <div id="stationMap" role="region" aria-label="新北春節定點收運地圖"></div>
    <p id="stationMapError" role="status" hidden>無法載入地圖，仍可使用下方地址清單。</p>
    <p id="mapped"></p>
  </div>
  <p id="stationEmpty" hidden>這些條件下沒有定點，請換個時間或清除條件。</p>
  <p class="station-source" id="stationUnmapped" hidden>這些定點尚無可核對的座標。請用「查地址」查詢周邊地圖。</p>
  <ul id="stationList">{locations}</ul>
  <button id="stationMore" type="button" hidden>顯示更多定點</button>
  <p class="station-credit">「查地址」會在新分頁用 Google 地圖搜尋。開啟站內地圖後，OpenStreetMap 會收到地圖瀏覽範圍。</p>
</div>
<p class="station-credit">路口座標 {external("https://www.openstreetmap.org/copyright", "© OpenStreetMap contributors（ODbL）")}。其餘座標參考{external("https://data.ntpc.gov.tw/", "新北市政府開放資料")}及{external("https://data.gov.tw/dataset/12063", "衛福部公共場所 AED 位置資訊")}。</p>"""


def build(root, site, asset):
    target = root / "spring-2027"
    target.mkdir(exist_ok=True)
    url = site + "spring-2027/"
    title = "2027 春節垃圾車時間｜雙北除夕收運、新北定點地圖與台中假日班表"
    desc = "2027 過年垃圾車有收嗎？台北除夕夜照收，新北除夕提早至傍晚 6 點結束，雙北初一至初三停收。查新北春節定點的地址與時段，或看台中國定假日定點班表。"
    image = site + "assets/postcards/new-taipei.png"
    metadata = {"@context": "https://schema.org", "@type": "WebPage", "url": url,
                "name": title, "description": desc, "image": image, "dateModified": UPDATED,
                "inLanguage": "zh-Hant-TW", "spatialCoverage": [city[0] for city in CITIES.values()],
                "citation": [TAIPEI, NTPC, TAICHUNG]}
    navigation = "".join(f'<a href="#{slug}">{city[0]}</a>' for slug, city in CITIES.items())
    schedules = "\n".join(city_schedule(slug) for slug in CITIES)
    html = f"""<!DOCTYPE html>
<html lang="zh-Hant-TW">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{title}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<meta name="theme-color" content="#276747">
<meta property="og:type" content="website">
<meta property="og:url" content="{url}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="{image}">
<meta property="og:locale" content="zh_TW">
<meta property="og:site_name" content="台北倒垃圾">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{title}">
<meta name="twitter:description" content="{desc}">
<meta name="twitter:image" content="{image}">
<link rel="icon" href="../assets/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="../{asset('assets/page.css')}">
<link rel="stylesheet" href="../{asset('assets/spring-page.css')}">
<script type="application/ld+json">{json.dumps(metadata, ensure_ascii=False)}</script>
<script src="../{asset('assets/address.js')}" defer></script>
<script src="../{asset('assets/spring-page.js')}" defer></script>
</head>
<body>
<main class="wrap">
<nav class="top" aria-label="網站導覽"><a href="../"><img class="mark" src="../assets/icon.svg" alt="" width="30" height="30">台北倒垃圾</a><a href="#stations">{icon("map")}新北定點</a></nav>
<p id="archiveNote" class="warn" hidden>2027 年春節已過，以下為歷史紀錄。請回到平日班表查詢。</p>
<header>
  <div><p class="season">{icon("calendar")}2027 年 2 月 3 日至 11 日</p>
    <h1>春節垃圾車時間</h1>
    <p class="intro">雙北初一到初三沿線停收。<br>台中初一、初三改到定點收運。</p>
  </div>
  {trucks.hero("new-taipei", spring=True)}
</header>
<nav id="springCities" aria-label="查看各市春節清運安排">{navigation}</nav>
{schedules}
<section id="stations">
<h2>新北春節定點收運</h2>
<p id="stationArchive" class="warn" hidden>2027 年春節定點服務已結束。<a href="../new-taipei/">回新北查平日班表</a></p>
{station_finder(root, asset)}
</section>
<footer>本頁依各市公告整理，時間以台灣為準。臨時異動請以清潔隊最新公告為準。
<div class="footer-links"><a href="../privacy/">隱私權聲明</a><a href="../">台北倒垃圾</a><a href="../new-taipei/">新北倒垃圾</a><a href="../taichung/">台中倒垃圾</a>
<a href="https://sectools.tw/tools" target="_blank" rel="noopener noreferrer">更多 SecTools 生活工具</a></div></footer>
</main>
</body>
</html>
"""
    (target / "index.html").write_text(html, "utf-8")
    return {url: UPDATED}

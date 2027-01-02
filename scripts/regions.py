"""Generate one addressable city page per verified feed and a shared city chooser."""
from html import escape
import json
import re

from hwms import CITY, INDEX
import district_pages
import stickers
import trucks
import season

# Date of the last change to the public lookup pages, independent of feed checks.
LOOKUP_UPDATED = "2027-01-02"
DISTRICTS_UPDATED = "2027-01-02"
NAMES = {
    "": "台北市", "new-taipei": "新北市", "hsinchu-city": "新竹市",
    "taichung": "台中市", "tainan": "台南市", "yilan": "宜蘭縣",
    **{k: v.replace("臺", "台") for k, v in CITY.items()}
}
GROUPS = {
    "北部": ("", "new-taipei", "keelung", "taoyuan", "hsinchu-city", "hsinchu-county", "yilan"),
    "中部": ("miaoli", "taichung", "changhua", "nantou", "yunlin"),
    "南部": ("chiayi-city", "chiayi-county", "tainan", "kaohsiung", "pingtung"),
    "東部與離島": ("hualien", "taitung", "penghu", "kinmen", "lienchiang"),
}
LIVE = {"new-taipei", "taichung", "tainan", "kaohsiung"}
OFFICIAL_MAPS = {
    "taoyuan": "https://route.tyoem.gov.tw/",
    "hsinchu-city": "https://7966.hccg.gov.tw/WEB/cleanPoint.html",
    "keelung": "https://green-cycle.klcg.gov.tw/",
}
GEO = {"new-taipei", "tainan", "yilan"}
DIRECT = {
    "taichung": "https://data.gov.tw/dataset/84004",
    "tainan": "https://data.tainan.gov.tw/Resource/84df8cd6-8741-41ed-919c-5105a28ecd6d",
}
LABELS = {
    "zh": ("切換縣市", "在新分頁開啟，保留目前的查詢。", "關閉"),
    "en": ("Choose a city", "City pages open in Chinese in a new tab.", "Close"),
    "vi": ("Chọn thành phố", "Trang tiếng Trung sẽ mở trong thẻ mới.", "Đóng"),
    "id": ("Pilih kota", "Halaman berbahasa Mandarin dibuka di tab baru.", "Tutup"),
}
START = "<!-- city-menu -->"
END = "<!-- /city-menu -->"


def brand(slug):
    name = NAMES[slug]
    return (name if name[:2] in ("嘉義", "新竹") else name[:-1]) + "倒垃圾"


def published(root, slug):
    data = root / "data/tw"
    return not slug or slug in DIRECT or ((data / f"{slug}.json").is_file() and (data / f"{slug}.status.json").is_file())


def strip_menu(src):
    return src[:src.index(START)] + START + END + src[src.index(END) + len(END):]


def menu_icon(path):
    return f'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="{path}"/></svg>'


def with_menu(src, root, current="", lang="zh"):
    heading, note, close = LABELS[lang]
    chevron = menu_icon("m9 5 7 7-7 7")
    check = menu_icon("m4 12 5 5L20 6")
    cross = menu_icon("m6 6 12 12M18 6 6 18")
    groups = []
    for name, slugs in GROUPS.items():
        links = []
        for slug in slugs:
            if not published(root, slug):
                continue
            text = brand(slug)
            if slug == current:
                links.append(f'<span aria-current="page">{text}{check}</span>')
            else:
                path = slug + "/" if slug else "./"
                links.append(f'<a href="{path}" target="_blank" rel="noopener noreferrer">{text}{chevron}</a>')
        if links:
            groups.append(f'<section lang="zh-Hant"><h3>{name}</h3><div>{"".join(links)}</div></section>')
    dialog = f"""<dialog id="cityDialog" aria-labelledby="cityTitle" aria-describedby="cityNote">
    <div class="city-sheet" data-nosnippet>
      <form method="dialog"><h2 id="cityTitle">{heading}</h2><button type="submit" aria-label="{close}">{cross}</button></form>
      <p id="cityNote">{note}</p>
      {''.join(groups)}
    </div>
  </dialog>"""
    return strip_menu(src).replace(START + END, START + "\n  " + dialog + "\n  " + END)


def between(src, start, end):
    a = src.index(start)
    return src[a:src.index(end, a)]


def album_link(slug):
    return f"""<a class="hero-art album-link" href="trucks/" target="_blank" rel="noopener noreferrer">
    {trucks.hero(slug, spring=True)}
    <span><span data-i18n>小車圖鑑</span>{menu_icon('m9 5 7 7-7 7')}</span>
    </a>"""


def search_copy(slug, districts):
    """Return the page title, short visible introduction and search description."""
    city = NAMES[slug]
    prefix = city + "垃圾車時間查詢｜"
    if slug == "taichung":
        return ("台中垃圾車幾點到？查今天清運時間、回收日與即時位置",
                f"輸入路名或門牌，查台中市 {districts} 區的清運時間與資源回收日。車輛位置依市府 GPS 回報顯示。",
                f"台中市垃圾車今天有收嗎？輸入路名、門牌或里名，查西屯、北屯等 {districts} 區的清運點、下一班表定時間和資源回收日。開啟車輛即時位置，可看市府最近的 GPS 回報。")
    if slug == "new-taipei":
        lead = "用定位或路名找附近清運點，查看下一班表定時間。"
        return (prefix + "清運點地圖、下一班倒數與車輛位置", lead,
                f"在地圖上找新北市 {districts} 區的垃圾車停靠點，查每週收運日和下一班表定時間。選好清運點後可查這條路線近 5 分鐘的 GPS 回報，位置可能延遲。")
    if slug in LIVE:
        feature = "清運點地圖" if slug in GEO else "清運路線"
        lead = f"查{city}垃圾車班表，也能看市府最近回報的車輛位置。"
        lookup = "用地圖或路名" if slug in GEO else "輸入路名或選擇行政區，"
        return (prefix + feature + "與車輛位置", lead,
                f"{lookup}查{city}垃圾車的收運日和下一班表定時間。可另看市府提供的 GPS 位置與回報時間，倒數依班表計算。")
    if slug in GEO:
        lead = f"用地圖找{city}的清運點，查收運日和下一班時間。"
        return (prefix + "清運點地圖與收運日", lead,
                f"開啟定位或輸入路名，查{city} {districts} 個鄉鎮市的垃圾車停靠點。各路線收運日不同，選好地點就能看下一班表定時間、設定每週提醒。")
    if slug in {"chiayi-city", "hsinchu-city"}:
        lead = f"輸入路名或地標，查{city}垃圾車幾點到。"
        return (prefix + "清運路線與收運日", lead,
                lead + "可直接搜尋全市班表，查看各站的清運路線、每週收運日和下一班時間，也能收藏常用地點。")
    if slug == "lienchiang":
        lead = "選擇鄉別或輸入村名，查馬祖垃圾車的收運日和時間。"
        return (prefix + "馬祖清運路線與收運日", lead,
                "查連江縣南竿、北竿、莒光、東引的垃圾車時間。選擇鄉別或輸入地標，查看各站收運日、下一班表定時間，設定每週提醒。")
    area = "區" if city.endswith("市") else "個鄉鎮市"
    lead = f"輸入路名或地標，查{city}垃圾車的收運日和時間。"
    return (prefix + "清運路線與收運日", lead,
            f"查{city} {districts} {area}的垃圾車時間。輸入路名或地標，查看清運路線、每週收運日和下一班表定時間。收藏常用地點，下次開啟就能看倒數。")


def render(root, site, asset, src, slug, areas):
    title, city, url = brand(slug), NAMES[slug], site + slug + "/"
    weekly = slug in CITY
    agency = "環境部環境管理署" if weekly else city + "政府環境保護局"
    snapshot = None if slug in DIRECT else json.loads((root / f"data/tw/{slug}.json").read_bytes())
    source = INDEX if weekly else DIRECT.get(slug) or snapshot["source"]
    if slug == "taichung":
        # Keep the public map reachable even while the schedule feed is unavailable.
        source = "https://cleaner.epb.taichung.gov.tw/"
    live = slug in LIVE
    geo = slug in GEO
    districts = len({s[1] for s in snapshot["stops"] if s[1]}) if snapshot else len(areas)
    heading, lead, desc = search_copy(slug, districts)
    if slug in {"hsinchu-city", "chiayi-city"}:
        roads = ("光復路", "東大路", "中華路") if slug == "hsinchu-city" else ("民生南路", "文化路", "垂楊路")
        examples = [road for road in roads if any(road in stop[0] and "1" in "".join(stop[5:8]) for stop in snapshot["stops"])]
        if examples:
            lead = f"輸入{'、'.join(examples)}等路名，查{city}垃圾車幾點到。"
            desc = lead + "查看各站清運路線、每週收運日與下一班表定時間，也能收藏常用地點。"
    image = site + f"assets/postcards/{slug}.png"
    ld = {"@context": "https://schema.org", "@type": "WebApplication", "url": url, "name": title,
          "description": desc, "inLanguage": "zh-Hant-TW", "areaServed": city,
          "alternateName": heading.split("｜")[0], "image": image,
          "applicationCategory": "UtilitiesApplication", "operatingSystem": "Web"}
    head = f"""<!DOCTYPE html>
<html lang="zh-Hant-TW">
<head>
<meta charset="UTF-8">
<base href="../">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{heading}</title>
<link rel="canonical" href="{url}">
<meta name="description" content="{desc}">
<meta name="theme-color" content="#276747">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{title}">
<meta property="og:title" content="{heading}">
<meta property="og:url" content="{url}">
<meta property="og:description" content="{desc}">
<meta property="og:locale" content="zh_TW">
<meta property="og:image" content="{image}">
<meta property="og:image:alt" content="{city}垃圾車與在地地標插畫">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="{image}">
<meta name="twitter:title" content="{heading}">
<meta name="twitter:description" content="{desc}">
<link rel="icon" href="assets/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="assets/icon-180.png">
<link rel="stylesheet" href="{asset('assets/app.css')}">
<link rel="stylesheet" href="{asset('assets/spring.css')}">
<link rel="stylesheet" href="{asset('assets/stickers.css')}">
<script src="{asset('assets/stickers.js')}" defer></script>
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>"""
    if live or slug in OFFICIAL_MAPS:
        head += f'\n<link rel="stylesheet" href="{asset("assets/live.css")}">'
    flags = (" data-map" if geo else "") + (" data-weekly" if weekly else "")
    if slug in DIRECT:
        flags += " data-direct"
    schedule_script = f'<script src="{asset("assets/municipal.js")}"></script>' if slug in DIRECT else ""
    frequency = "開啟時直接向市府同步，使用期間每 12 小時" if slug in DIRECT else ("每週" if weekly else "每日")
    progress = "正在向市府下載並核對班表…" if slug in DIRECT else "正在核對最新班表…"
    nav = between(src, '<nav class="topbar"', '<span class="langs">').replace("台北倒垃圾", title)
    nav += '<button class="swap-city" type="button" onclick="document.getElementById(\'cityDialog\').showModal()">切換縣市</button></nav>'
    nav += "\n  " + with_menu(START + END, root, slug)
    saved = between(src, '<div id="offline"', "  <header>")
    saved = re.sub(r'<span data-i18n>目前離線.*?</span>', '<span>目前離線，無法重新確認班表。</span>', saved)
    art = album_link(slug)
    lookup = between(src, '<div class="workspace">', '  <div id="detail"')
    lookup = lookup.replace('<div class="workspace">', '<div class="workspace" inert>')
    # GPS and the timetable have separate sources and separate failure states.
    quick_live = ""
    if live:
        quick_live = f'<button type="button" id="liveBtn" data-city="{slug}">查車輛位置</button>'
    elif slug in OFFICIAL_MAPS:
        quick_live = (f'<a id="liveBtn" href="{escape(OFFICIAL_MAPS[slug])}" target="_blank" rel="noopener noreferrer" '
                      f'aria-label="{city}官方清運動態（另開分頁）">官方清運動態</a>')
    if quick_live:
        progress = "正在核對班表…"
    if slug == "taichung":
        lookup = lookup.replace("找清運點</h2>", "查清運時間</h2>").replace("輸入路名、門牌、里名或地標", "輸入路名、門牌或里名")
    lookup = re.sub(r'\n      <button type="button" id="ntpcBtn".*?</button>', "", lookup)
    lookup = lookup.replace("台北市", city).replace("輸入路名、門牌、里名或地標", "輸入路名、門牌或地標")
    explanation = "選擇一個清運點，就能看各班次的收運日與下一班時間。"
    if slug in {"chiayi-city", "hsinchu-city"}:
        explanation = "官方班表以全市列出，請輸入路名或地標，或選擇全市瀏覽班次。"
    elif slug == "taichung":
        explanation = "點選清運點，看下一班幾點到、收什麼。"
    elif slug == "tainan":
        explanation = "市府班表暫缺龍崎區。各清運點的回收日可能不同，請先選擇班次。"
    elif slug == "yilan":
        explanation = "各線收運日不同。寒暑假與校園特殊班次請再向當地清潔隊確認。"
    detail = f"""<div id="detail" tabindex="-1">
    <section class="empty-detail">
      <div class="daily-heading"><h2>依行政區找班次</h2></div>
      <p class="region-guide">{explanation}</p>
      <div class="district-links" id="districtChoices"></div>
      <p class="exception">依官方班表計算，臨時調整以清潔隊公告為準。</p>
    </section>
  </div></div>"""
    share = between(src, '<div class="share-site"', '  <div class="skyline"')
    tools = between(src, '    <a href="https://sectools.tw/tools"', '  </div>\n  <div class="share-site"')
    footer = between(src, '<div class="footer-links">', '<script src="assets/address.js')
    license_url = "https://www.moenv.gov.tw/announcement/publicdeclare/913.html" if weekly else "https://data.gov.tw/license"
    live_script = f'<script src="{asset("assets/live.js")}"></script>' if live else ""
    # The municipal feed validator requires recycling coverage in every published district.
    recycling = set(areas) if slug in DIRECT else {s[1] for s in snapshot["stops"] if "1" in s[6]}
    pages = district_pages.build(root, site, asset, slug, city, areas, agency, source, flags, schedule_script, recycling, snapshot)
    return pages, f"""{head}
</head>
<body>
<main class="wrap pending" data-region="{slug}" data-name="{city}" data-agency="{agency}"{flags}>
  {nav}
  {saved}
  <header>
    <div class="hero-copy">
      <span class="day-lead" id="dayLead" data-nosnippet>{city}</span>
      <h1>{"台中垃圾車幾點到？" if slug == "taichung" else title}</h1>
      <p>{lead}</p>
    </div>
    {art}
  </header>
  <div class="sync-state" role="status" data-nosnippet>
    <span id="syncNote">{progress}</span>
    <a id="officialSource" href="{escape(source)}" target="_blank" rel="noopener noreferrer">{"市府查詢" if slug == "taichung" else "官方班表"}</a>
    <button type="button" id="retrySync" hidden>重新檢查</button>{quick_live}
  </div>
{season.link(slug)}
  {lookup}
  {detail}
{district_pages.directory(slug, areas)}
  {stickers.banner(asset, slug)}
  <div class="explore" data-nosnippet>
    <a href="./" target="_blank" rel="noopener noreferrer"><img src="assets/icon.svg" alt="" width="26" height="26"><span><b>台北倒垃圾</b><small>查台北市各區垃圾車班次</small></span></a>
{tools}  </div>
  {share}  {trucks.skyline(slug)}
  <footer>
    資料由{agency}提供 · <a href="{license_url}" rel="noopener noreferrer" target="_blank">資料開放授權</a> · <span id="updated"></span><br>
    本站{frequency}自動檢查班表。<span data-nosnippet>若檢查失敗或逾期，暫停倒數和提醒。已匯入的日曆行程須自行更新。</span>
    {footer}
{schedule_script}
<script src="{asset('assets/spring.js')}"></script>
<script src="{asset('assets/regions.js')}"></script>
<script src="{asset('assets/address.js')}"></script>
{live_script}
<script src="{asset('assets/app.js')}"></script>
</body>
</html>
"""


def build(root, site, asset):
    home = root / "index.html"
    src = with_menu(home.read_text("utf-8"), root)
    src = src.replace(between(src, '<a class="hero-art', '  </header>'), album_link("") + "\n")
    src = src.replace(between(src, '<!-- spring -->', '<!-- /spring -->'), '<!-- spring -->' + season.link())
    src = src.replace(between(src, '<div class="sticker-promo"', '  <div class="explore"'), stickers.banner(asset) + "\n")
    src = src.replace(between(src, '<div class="skyline"', '  <footer>'), trucks.skyline("") + "\n")
    home.write_text(src, "utf-8")
    catalog = json.loads((root / "scripts/districts.json").read_bytes())
    urls = {}
    for slug in NAMES:
        if not slug or not published(root, slug):
            continue
        out = root / slug / "index.html"
        out.parent.mkdir(exist_ok=True)
        pages, html = render(root, site, asset, src, slug, catalog.get(slug, {}))
        out.write_text(html, "utf-8")
        urls[site + slug + "/"] = LOOKUP_UPDATED
        urls.update(dict.fromkeys(pages, DISTRICTS_UPDATED))
    return urls

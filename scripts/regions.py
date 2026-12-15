"""Generate one addressable city page per verified feed and a shared city chooser."""
from html import escape
import json
import re

from hwms import CITY, INDEX
import trucks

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
    <div class="city-sheet">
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
    {trucks.hero(slug)}
    <span><span data-i18n>小車圖鑑</span>{menu_icon('m9 5 7 7-7 7')}</span>
    </a>"""


def render(root, site, asset, src, slug):
    title, city, url = brand(slug), NAMES[slug], site + slug + "/"
    weekly = slug in CITY
    agency = "環境部環境管理署" if weekly else city + "政府環境保護局"
    source = INDEX if weekly else DIRECT.get(slug) or json.loads((root / f"data/tw/{slug}.json").read_bytes())["source"]
    live = slug in LIVE
    geo = slug in GEO
    desc = f"查詢{city}垃圾車清運時間與收運日，按路名或行政區找清運點，查看下一班倒數、收藏地點與設定每週提醒。"
    if live:
        desc += "可另查看官方車輛動態。"
    heading = f"{title}｜{city}垃圾車時間查詢、清運路線與提醒"
    ld = {"@context": "https://schema.org", "@type": "WebApplication", "url": url, "name": title,
          "description": desc, "inLanguage": "zh-Hant-TW", "areaServed": city,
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
<meta property="og:title" content="{heading}">
<meta property="og:url" content="{url}">
<meta property="og:description" content="{desc}">
<meta property="og:locale" content="zh_TW">
<link rel="icon" href="assets/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="assets/icon-180.png">
<link rel="stylesheet" href="{asset('assets/app.css')}">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>"""
    if live:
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
    live_button = f'<button type="button" id="liveBtn" data-city="{slug}">車輛即時位置</button>' if live else ""
    lookup = re.sub(r'\n      <button type="button" id="ntpcBtn".*?</button>',
                    "\n      " + live_button if live else "", lookup)
    lookup = lookup.replace("台北市", city).replace("輸入路名、門牌、里名或地標", "輸入路名、門牌或地標")
    explanation = "選擇一個清運點，就能看各班次的收運日與下一班時間。"
    if slug in {"chiayi-city", "hsinchu-city"}:
        explanation = "官方班表以全市列出，請輸入路名或地標，或選擇全市瀏覽班次。"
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
    share = between(src, '<div class="share-site">', '  <div class="skyline"')
    tools = between(src, '    <a href="https://sectools.tw/tools"', '  </div>\n  <div class="share-site">')
    footer = between(src, '<div class="footer-links">', '<script src="assets/app.js')
    license_url = "https://www.moenv.gov.tw/announcement/publicdeclare/913.html" if weekly else "https://data.gov.tw/license"
    live_script = f'<script src="{asset("assets/live.js")}" defer></script>' if live else ""
    return f"""{head}
</head>
<body>
<main class="wrap pending" data-region="{slug}" data-name="{city}" data-agency="{agency}"{flags}>
  {nav}
  {saved}
  <header>
    <div class="hero-copy">
      <span class="day-lead" id="dayLead">{city}</span>
      <h1>{title}</h1>
      <p>查附近清運點、下一班時間與每週收運日。</p>
    </div>
    {art}
  </header>
  <div class="sync-state" role="status">
    <span id="syncNote">{progress}</span>
    <a id="officialSource" href="{escape(source)}" target="_blank" rel="noopener noreferrer">官方班表 ↗</a>
    <button type="button" id="retrySync" hidden>重新檢查</button>
  </div>
  {lookup}
  {detail}
  <div class="explore">
    <a href="./" target="_blank" rel="noopener noreferrer"><img src="assets/icon.svg" alt="" width="26" height="26"><span><b>台北倒垃圾</b><small>查台北市各區垃圾車班次</small></span></a>
{tools}  </div>
  {share}  {trucks.skyline(slug)}
  <footer>
    資料由{agency}提供 · <a href="{license_url}" rel="noopener noreferrer" target="_blank">資料開放授權</a> · <span id="updated"></span><br>
    本站{frequency}自動檢查班表。若檢查失敗或逾期，暫停倒數和提醒。已匯入的日曆行程須自行更新。
    {footer}
{schedule_script}
<script src="{asset('assets/regions.js')}"></script>
<script src="{asset('assets/app.js')}"></script>
{live_script}
</body>
</html>
"""


def build(root, site, asset):
    home = root / "index.html"
    src = with_menu(home.read_text("utf-8"), root)
    src = src.replace(between(src, '<a class="hero-art', '  </header>'), album_link("") + "\n")
    src = src.replace(between(src, '<div class="skyline"', '  <footer>'), trucks.skyline("") + "\n")
    home.write_text(src, "utf-8")
    urls = {}
    for slug in NAMES:
        if not slug or not published(root, slug):
            continue
        out = root / slug / "index.html"
        out.parent.mkdir(exist_ok=True)
        out.write_text(render(root, site, asset, src, slug), "utf-8")
        urls[site + slug + "/"] = "2026-12-15"
    return urls

"""Build addressable district timetables. All times come from the verified city feed at runtime."""
import json
from html import escape
from urllib.parse import quote

import trucks


def directory(slug, areas):
    if not areas:
        return ""
    links = "".join(f'<a href="{slug}/{quote(area)}/">{escape(area)}</a>' for area in areas)
    return f"""<section class="districts" aria-label="行政區時刻表">
    <h2>各區垃圾車時間表</h2>
    <p>按星期和收運項目查班次，也可以把常用的鄉鎮市區加入瀏覽器書籤。</p>
    <div class="district-links">{links}</div>
  </section>"""


def build(root, site, asset, slug, city, areas, agency, source, flags, schedule_script, recycling):
    urls = []
    parent = slug + "/"
    for area, places in areas.items():
        route = parent + quote(area) + "/"
        url = site + route
        extra = "資源回收日" if area in recycling else "每週收運日"
        title = f"{city}{area}垃圾車時間查詢｜清運路線與{extra}"
        examples = f"可從{'、'.join(places[:3])}等地點查起。" if places else ""
        filters = "星期、一般垃圾或資源回收" if area in recycling else "星期、路名或地標"
        desc = f"查{city}{area}每週垃圾車到站時間，依{filters}篩選清運點。{examples}點選班次查看完整週表、下一班倒數與提醒。"
        if "data-map" in flags:
            desc += "另可開啟清運點地圖。"
        trail = [(city + "垃圾車時間查詢", site + parent), (area + "垃圾車時間表", url)]
        schema = [{"@context": "https://schema.org", "@type": "BreadcrumbList",
                   "itemListElement": [{"@type": "ListItem", "position": i, "name": label, "item": item}
                                       for i, (label, item) in enumerate(trail, 1)]},
                  {"@context": "https://schema.org", "@type": "WebPage", "name": title,
                   "url": url, "description": desc, "inLanguage": "zh-Hant-TW",
                   "spatialCoverage": {"@type": "Place", "name": city + area}}]
        tips = "".join(f'<button type="button">{escape(name)}</button>' for name in places)
        jump = f'<a class="area-jump" href="{parent}?map=1#{quote(area)}">清運點地圖</a>' if "data-map" in flags else ""
        markup = f"""<!DOCTYPE html>
<html lang="zh-Hant-TW">
<head>
<meta charset="UTF-8">
<base href="../../">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)}</title>
<meta name="description" content="{escape(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:title" content="{escape(title)}">
<meta property="og:description" content="{escape(desc)}">
<meta property="og:url" content="{url}">
<meta name="theme-color" content="#276747">
<link rel="icon" href="assets/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="{asset('assets/app.css')}">
<link rel="stylesheet" href="{asset('assets/district.css')}">
<script type="application/ld+json">{json.dumps(schema, ensure_ascii=False)}</script>
</head>
<body>
<main class="wrap pending" data-region="{slug}" data-district="{area}" data-name="{city}" data-agency="{agency}"{flags}>
  <nav class="topbar" aria-label="行政區導覽">
    <a class="brand" id="cityPicker" href="{parent}"><img class="brand-mark" src="assets/icon.svg" alt="">{city}垃圾車</a>
{jump}
  </nav>
  <header>
    <div><p class="place-label">{city}清運時刻表</p>
      <h1>{area}垃圾車時間</h1>
      <p>選擇收運日，查各站的表定時間與收運項目。</p>
    </div>
    <a class="hero-art" href="trucks/{slug}/" aria-label="查看{city}小車圖鑑">{trucks.hero(slug)}</a>
  </header>
  <div class="sync-state" role="status" data-nosnippet>
    <span id="syncNote">正在核對{area}班表…</span>
    <a id="officialSource" href="{escape(source)}" target="_blank" rel="noopener noreferrer">官方班表</a>
    <button type="button" id="retrySync" hidden>重新檢查</button>
  </div>
  <noscript>查詢最新班次需要 JavaScript，也可以直接開啟上方官方班表。</noscript>
  <section class="workspace" aria-labelledby="districtTitle" inert>
    <div class="filters-area">
      <h2 id="districtTitle">找{area}清運點</h2>
      <div class="query-area">
        <input id="areaQuery" type="search" aria-label="搜尋路名、門牌或地標" placeholder="路名、門牌或地標" autocomplete="off">
        <select id="material" aria-label="收運項目"><option value="">全部項目</option></select>
      </div>
      <div class="places">{tips}</div>
      <div id="days" role="group" aria-label="收運日" data-nosnippet></div>
      <div class="summary-row"><span id="dayLead" tabindex="-1" role="status" data-nosnippet></span><button id="resetArea" type="button">重設</button></div>
    </div>
    <div data-nosnippet>
      <div id="areaResults"></div>
      <button id="more" type="button" hidden>顯示更多班次</button>
    </div>
  </section>
  <p class="area-note">點選班次可查看每週收運項目、設定提醒或收藏。時間依{escape(agency)}班表列出，僅顯示可確認收運日的班次。臨時調整以清潔隊公告為準。</p>
  <footer><a href="{parent}">回到{city}查詢其他地區</a>　<a href="privacy/">隱私權聲明</a></footer>
</main>
{schedule_script}
<script src="{asset('assets/regions.js')}"></script>
<script src="{asset('assets/address.js')}"></script>
<script src="{asset('assets/district.js')}"></script>
</body>
</html>
"""
        target = root / slug / area
        target.mkdir(exist_ok=True)
        (target / "index.html").write_text(markup, "utf-8")
        urls.append(url)
    return urls

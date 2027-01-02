"""Build addressable district timetables. All times come from the verified city feed at runtime."""
import json
from html import escape
from urllib.parse import quote

import trucks
import season


def directory(slug, areas):
    if not areas:
        return ""
    links = "".join(f'<a href="{slug}/{quote(area)}/">{escape(area)}</a>' for area in areas)
    label = f"台中市垃圾車時間表（{len(areas)} 區）" if slug == "taichung" else "各區垃圾車時間表"
    return f"""<details class="districts schedule-index">
    <summary>{label}</summary>
    <p>選一區，按星期或收運項目查班次。</p>
    <div class="district-links">{links}</div>
  </details>"""


def local_examples(areas, snapshot):
    """Do not keep advertising examples removed from the official timetable."""
    if snapshot is None:  # 台中、台南在瀏覽器下載班表，由 district.js 驗證捷徑。
        return areas
    matches = {area: set() for area in areas}
    for stop in snapshot["stops"]:
        area = stop[1]
        if area not in areas or not any("1" in flags for flags in stop[5:8]):
            continue
        village = stop[10] if len(stop) > 10 else ""
        address = stop[0] + "|" + (village or "")
        matches[area].update(name for name in areas[area] if name in address)
    return {area: [name for name in places if name in matches[area]] for area, places in areas.items()}


def other_areas(parent, city, areas, area):
    links = "".join(f'<a href="{parent}{quote(name)}/">{escape(name)}</a>' for name in areas if name != area)
    if not links:
        return ""
    return f"""<details class="other-areas">
    <summary>查{city}其他地區的垃圾車時間</summary>
    <nav class="district-links" aria-label="{city}其他地區時刻表">{links}</nav>
  </details>"""


def build(root, site, asset, slug, city, areas, agency, source, flags, schedule_script, recycling, snapshot):
    urls = []
    parent = slug + "/"
    for area, places in local_examples(areas, snapshot).items():
        route = parent + quote(area) + "/"
        url = site + route
        extra = "資源回收日" if area in recycling else "每週收運日"
        feature = "清運點地圖" if "data-map" in flags else "清運路線"
        title = f"{city}{area}垃圾車時間表｜{feature}與{extra}"
        examples = f"點選{'、'.join(places[:3])}，或輸入地址" if places else "輸入地址或地標"
        guide = "輸入地址或點選下方地名" if places else "輸入地址或地標"
        desc = f"{city}{area}垃圾車幾點到？{examples}查各站表定時間和{extra}。按星期和收運項目篩選班次，也能設定到站前提醒。"
        trail = [(city + "垃圾車時間查詢", site + parent), (area + "垃圾車時間表", url)]
        schema = [{"@context": "https://schema.org", "@type": "BreadcrumbList",
                   "itemListElement": [{"@type": "ListItem", "position": i, "name": label, "item": item}
                                       for i, (label, item) in enumerate(trail, 1)]},
                  {"@context": "https://schema.org", "@type": "WebPage", "name": title,
                   "url": url, "description": desc, "inLanguage": "zh-Hant-TW",
                   "isBasedOn": source, "isPartOf": {"@id": site + parent},
                   "spatialCoverage": {"@type": "AdministrativeArea", "name": area,
                                       "containedInPlace": {"@type": "AdministrativeArea", "name": city}}}]
        metadata = json.dumps(schema, ensure_ascii=False).replace("</", "<\\/")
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
<meta property="og:locale" content="zh_TW">
<meta property="og:title" content="{escape(title)}">
<meta property="og:description" content="{escape(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{site}assets/postcards/{slug}.png">
<meta property="og:image:alt" content="{city}垃圾車插圖">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{escape(title)}">
<meta name="twitter:description" content="{escape(desc)}">
<meta name="theme-color" content="#276747">
<link rel="icon" href="assets/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="{asset('assets/app.css')}">
<link rel="stylesheet" href="{asset('assets/spring.css')}">
<link rel="stylesheet" href="{asset('assets/district.css')}">
<script type="application/ld+json">{metadata}</script>
</head>
<body>
<main class="wrap pending" data-region="{slug}" data-district="{area}" data-name="{city}" data-agency="{agency}"{flags}>
  <nav class="topbar" aria-label="行政區導覽">
    <a class="brand" id="cityPicker" href="{parent}"><img class="brand-mark" src="assets/icon.svg" alt="">{city}垃圾車</a>
{jump}
  </nav>
  <header>
    <div>
      <h1><span class="place-label">{city}</span>{area}垃圾車時間表</h1>
      <p>{guide}，查各站的表定時間與{extra}。</p>
    </div>
    <a class="hero-art" href="trucks/{slug}/" aria-label="查看{city}小車圖鑑">{trucks.hero(slug, spring=True)}</a>
  </header>
  <div class="sync-state" role="status" data-nosnippet>
    <span id="syncNote">正在核對{area}班表…</span>
    <a id="officialSource" href="{escape(source)}" target="_blank" rel="noopener noreferrer">官方班表</a>
    <button type="button" id="retrySync" hidden>重新檢查</button>
  </div>
{season.link(slug)}
  <noscript>查詢最新班次需要 JavaScript，也可以直接開啟上方官方班表。</noscript>
  <section class="workspace" aria-labelledby="districtTitle" inert>
    <div class="filters-area">
      <h2 id="districtTitle">找{area}清運點</h2>
      <div class="query-area">
        <input id="areaQuery" type="search" aria-label="搜尋{area}路名、門牌、村里或地標" placeholder="路名、村里或地標" autocomplete="off">
        <select id="material" aria-label="收運項目"><option value="">全部項目</option></select>
      </div>
      <div class="places" role="group" aria-label="{area}快速查詢">{tips}</div>
      <div id="days" role="group" aria-label="收運日" data-nosnippet></div>
      <div class="summary-row"><span id="dayLead" tabindex="-1" role="status" data-nosnippet></span><button id="resetArea" type="button">重設</button></div>
    </div>
    <div data-nosnippet>
      <div id="areaResults"></div>
      <button id="more" type="button" hidden>顯示更多班次</button>
    </div>
  </section>
  <p class="area-note">點選班次可查看每週收運項目、設定提醒或收藏。時間依{escape(agency)}班表列出，僅顯示可確認收運日的班次。臨時調整以清潔隊公告為準。</p>
  {other_areas(parent, city, areas, area)}
  <footer><a href="{parent}">回到{city}查詢其他地區</a>　<a href="privacy/">隱私權聲明</a></footer>
</main>
{schedule_script}
<script src="{asset('assets/spring.js')}"></script>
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

#!/usr/bin/env python3
"""由 data/*.json 產生各行政區、各里的靜態查詢頁與 sitemap.xml（只用標準函式庫）。

讓搜尋引擎直接索引「大安區民輝里垃圾車時間」這類長尾關鍵字；
每個清運點連回首頁的可分享網址（#行政區~里~stopKey），開啟即顯示倒數與日曆。
"""
import json
import re
import shutil
from html import escape
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://tpe-trash-countdown.sectools.tw/"
DISTRICT_DIR = re.compile(r"^[一-鿿]+區$")
DATASET = "https://data.taipei/dataset/detail?id=6bb3304b-4f46-4bb0-8cd1-60c66dcd1cae"
TODAY_DIR = "今天有垃圾車嗎"
# 官方將瑞光路 112 巷的清運點從舊資料的「瑞元里」更正為湖元里。
VILLAGE_REDIRECTS = {"內湖區": {"瑞元里": "湖元里"}}
ROMAN = {"中正區": "Zhongzheng", "大同區": "Datong", "中山區": "Zhongshan", "松山區": "Songshan", "大安區": "Da'an", "萬華區": "Wanhua",
         "信義區": "Xinyi", "士林區": "Shilin", "北投區": "Beitou", "內湖區": "Neihu", "南港區": "Nangang", "文山區": "Wenshan"}
WD = "日一二三四五六"
_ICONS = {
    "truck": '<path d="M2.5 6.5h11v10h-11zM13.5 9.5h4.2l3.3 3.8v3.2h-7.5"/><circle cx="7" cy="17.5" r="2"/><circle cx="17" cy="17.5" r="2"/>',
    "calendar": '<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
    "recycle": '<path d="M19.5 12a7.5 7.5 0 0 1-13.4 4.6M4.5 12a7.5 7.5 0 0 1 13.4-4.6"/><path d="M18.4 3.5v4.3h-4.3M5.6 20.5v-4.3h4.3"/>',
    "leaf": '<path d="M5 19.5C5 11 10 5 20 4.5c0 10-6 15-14 15"/><path d="M5 19.5c3-4.5 6.5-7.5 10.5-9.5"/>',
}


def icon(name):
    return f'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">{_ICONS[name]}</svg>'



def esc(value):
    return escape(str(value), quote=True)


def app_hash(city, stop):
    # 與 index.html 的 stopKey / history.replaceState 格式一致
    key = f"{stop[0]}|{stop[2]}|{stop[8]}"
    return "#" + quote(f"{city}~{stop[1]}~{key}", safe="")


def page(title, description, canonical, depth, body, ld, attrs=""):
    up = "../" * depth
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
<link rel="stylesheet" href="{up}assets/page.css">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
<script src="{up}assets/page.js" defer></script>
</head>
<body>
<main class="wrap"{attrs}>
<nav class="top" aria-label="網站導覽"><a href="{up}"><img class="mark" src="{up}assets/icon.svg" alt="" width="30" height="30"> 台北倒垃圾</a></nav>
{body}
<footer>資料來源：<a href="https://data.taipei/dataset/detail?id=6bb3304b-4f46-4bb0-8cd1-60c66dcd1cae" rel="noopener">臺北市資料大平臺「臺北市垃圾車點位路線資訊」</a>，每月自動更新。表定時間僅供參考，實際以現場為準；颱風、節慶停收請看<a href="https://www.dep.gov.taipei/" rel="noopener">環保局公告</a>。<br>由 <a href="https://sectools.tw/tools">sectools.tw</a> 製作的生活小工具・姊妹站：<a href="https://ntpc-trash-countdown.sectools.tw/">新北市垃圾車時間查詢</a></footer>
</main>
</body>
</html>
"""


RULES = f"""<div class="rules">
<div><b>{icon("calendar")}週三、週日停收</b>一般垃圾、資源回收、廚餘皆停收。</div>
<div><b>{icon("recycle")}資源回收分類</b>週一、五收平面類（紙類、衣物）；週二、四、六收立體類（瓶罐、容器）。</div>
<div><b>{icon("leaf")}廚餘</b>與垃圾車同時段收運，生廚餘、熟廚餘分開投入。</div>
</div>"""


def breadcrumbs(items):
    return {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": name, "item": url}
            for i, (name, url) in enumerate(items)
        ],
    }


def stop_rows(city, stops, depth):
    up = "../" * depth
    rows = []
    for s in sorted(stops, key=lambda s: (s[2], s[0])):
        rows.append(
            f'<tr><td class="t">{esc(s[2])}</td><td>{esc(s[0])}</td>'
            f'<td class="r">{esc(s[8])}</td>'
            f'<td><a href="{up}{app_hash(city, s)}">倒數＋日曆 →</a></td></tr>'
        )
    return (
        '<table class="stops"><thead><tr><th>抵達</th><th>清運點</th><th class="r">路線車次</th><th>提醒</th></tr></thead><tbody>'
        + "".join(rows)
        + "</tbody></table>"
    )


def page_attrs(stops):
    # 全部清運點的收運日相同時，才讓 page.js 顯示「今天有沒有收」
    first, last = time_range(stops)
    flag_sets = {f for s in stops for f in (s[5], s[6], s[7])}
    flags = flag_sets.pop() if len(flag_sets) == 1 else ""
    return f' data-flags="{esc(flags)}" data-first="{esc(first)}" data-last="{esc(last)}"'


TODAY = '<p id="today" class="today" role="status" hidden></p>'


def filter_box(placeholder):
    return (
        f'<input type="search" id="filter" class="filter" placeholder="{esc(placeholder)}" aria-label="{esc(placeholder)}" hidden>'
        '<p id="filterEmpty" class="lead" hidden>沒有符合的項目，試試只輸入路名。</p>'
    )


def iso_date(updated):
    return "-".join(f"{int(p):02d}" for p in updated.split("/"))


def source_line(updated):
    return (
        f'<p class="source">資料來源：<a href="{DATASET}" rel="noopener">臺北市資料大平臺「臺北市垃圾車點位路線資訊」</a>'
        f'（臺北市政府環境保護局提供）・資料更新：{esc(updated)}・本站每月自動同步</p>'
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


def time_range(stops):
    times = sorted(s[2] for s in stops)
    return times[0], times[-1]


def overnight_note(last):
    if last.startswith("24:"):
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


def main():
    index = json.loads((ROOT / "data/index.json").read_text("utf-8"))
    updated = index["updated"]

    # 先清掉舊的產生頁（只刪「XX區」資料夾），避免里別異動後留下過期頁面
    for child in ROOT.iterdir():
        if child.is_dir() and DISTRICT_DIR.match(child.name):
            shutil.rmtree(child)

    urls = [SITE]
    for c in index["cities"]:
        city = c["name"]
        stops = json.loads((ROOT / f"data/{city}.json").read_text("utf-8"))["stops"]
        villages = {}
        for s in stops:
            villages.setdefault(s[1] or "其他", []).append(s)
        city_url = f"{SITE}{quote(city)}/"
        urls.append(city_url)

        # ---- 各里頁 ----
        names = sorted(villages, key=lambda v: v)
        for v in names:
            vstops = villages[v]
            first, last = time_range(vstops)
            v_url = f"{city_url}{quote(v)}/"
            urls.append(v_url)
            title = f"{city}{v}垃圾車時間表｜{len(vstops)} 個清運點幾點到？"
            desc = (
                f"台北市{city}{v}垃圾車時間：共 {len(vstops)} 個清運點，表定 {first}～{last} 抵達。"
                f"點選清運點即可看即時倒數、一鍵加入手機日曆提醒。週三、週日停收。"
            )
            others = [o for o in names if o != v]
            body = f"""<p class="crumb"><a href="../../">台北市</a> › <a href="../">{esc(city)}</a> › {esc(v)}</p>
<h1>{esc(city)}{esc(v)}垃圾車時間</h1>
<p class="lead">共 {len(vstops)} 個清運點，表定 {esc(first)}～{esc(last)} 抵達。點「倒數＋日曆」可看下一班倒數、加入每週提醒。資料更新：{esc(updated)}</p>
{TODAY}{overnight_note(last)}
<a class="cta" href="../../#{quote(f'{city}~{v}', safe='')}">{icon("truck")}開啟即時倒數</a>
{RULES}
<h2>{esc(v)}清運點與抵達時間</h2>
{filter_box("篩選路名、地標，例如：公園、二段")}
{stop_rows(city, vstops, 2)}
{source_line(updated)}
<h2>{esc(city)}其他里</h2>
<div class="links">{"".join(f'<a href="../{quote(o)}/">{esc(o)}</a>' for o in others)}</div>"""
            ld = [
                breadcrumbs([("台北市垃圾車時間查詢", SITE), (city, city_url), (v, v_url)]),
                webpage_ld(title, v_url, updated),
            ]
            out = ROOT / city / v / "index.html"
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text(page(title, desc, v_url, 2, body, ld, page_attrs(vstops)), "utf-8")

        # ---- 行政區頁 ----
        first, last = time_range(stops)
        title = f"{city}垃圾車時間查詢｜{len(names)} 個里、{len(stops)} 個清運點"
        desc = (
            f"台北市{city}垃圾車幾點到？{len(names)} 個里、{len(stops)} 個清運點的表定抵達時間（{first}～{last}），"
            f"即時倒數、GPS 找最近清運點、加入手機日曆提醒。週三、週日停收。"
        )
        body = f"""<p class="crumb"><a href="../">台北市</a> › {esc(city)}</p>
<h1>{esc(city)}垃圾車時間查詢</h1>
<p class="lead">{len(names)} 個里、{len(stops)} 個清運點，表定 {esc(first)}～{esc(last)} 收運。選你家的里，看每個清運點幾點到。資料更新：{esc(updated)}</p>
{TODAY}{overnight_note(last)}
<a class="cta" href="../#{quote(city, safe='')}">{icon("truck")}開啟即時倒數與定位</a>
{RULES}
<h2>選擇里別</h2>
{filter_box("篩選里名")}
<div class="links" id="villages">{"".join(f'<a href="{quote(v)}/">{esc(v)}<span>{len(villages[v])} 點</span></a>' for v in names)}</div>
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
                        "text": f"{city}共 {len(stops)} 個清運點，表定抵達時間介於 {first} 到 {last}，各清運點時間不同，可在本頁選里查詢。",
                    },
                },
                {
                    "@type": "Question",
                    "name": f"{city}垃圾車哪幾天停收？",
                    "acceptedAnswer": {
                        "@type": "Answer",
                        "text": "台北市每週三、週日停收垃圾、資源回收與廚餘；週一、五回收平面類，週二、四、六回收立體類。",
                    },
                },
            ],
        }
        ld = [breadcrumbs([("台北市垃圾車時間查詢", SITE), (city, city_url)]), faq, webpage_ld(title, city_url, updated)]
        (ROOT / city / "index.html").write_text(page(title, desc, city_url, 1, body, ld, page_attrs(stops)), "utf-8")
        for old, new in VILLAGE_REDIRECTS.get(city, {}).items():
            if old not in villages and new in villages:
                write_village_redirect(city, old, new)

    urls.append(build_today(index, updated))
    urls.extend(build_lang_pages())

    lastmod = iso_date(updated)
    sitemap = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for u in urls:
        sitemap.append(f"  <url><loc>{esc(u)}</loc><lastmod>{lastmod}</lastmod></url>")
    sitemap.append("</urlset>")
    (ROOT / "sitemap.xml").write_text("\n".join(sitemap) + "\n", "utf-8")
    print(f"built {len(urls) - 1} pages")


def build_today(index, updated):
    """「今天有垃圾車嗎」：完全由每週固定規則與現有資料產生，今天／明天的狀態由 page.js 依台北時間計算。"""
    all_stops, per_city = [], []
    for c in index["cities"]:
        stops = json.loads((ROOT / f"data/{c['name']}.json").read_text("utf-8"))["stops"]
        all_stops.extend(stops)
        per_city.append((c["name"], stops))
    first, last = time_range(all_stops)
    flag_sets = {s[5] for s in all_stops}
    garbage = flag_sets.pop() if len(flag_sets) == 1 else ""
    recycle_sets = {s[6] for s in all_stops}
    recycle = recycle_sets.pop() if len(recycle_sets) == 1 else ""
    kind = lambda d: "平面類（紙類、衣物）" if d in (1, 5) else "立體類（瓶罐、容器）"
    rows = []
    for d in [1, 2, 3, 4, 5, 6, 0]:
        g = "有收" if garbage and garbage[d] == "1" else ("停收" if garbage else "依清運點而定")
        rc = (kind(d) if recycle[d] == "1" else "停收") if recycle else "依清運點而定"
        cls = "" if g == "有收" else ' class="off"'
        rows.append(f'<tr data-wd="{d}"{cls}><th>週{WD[d]}</th><td>{g}</td><td>{g}</td><td>{rc}</td></tr>')
    city_rows = "".join(
        f'<tr><td><a href="../{quote(name)}/">{esc(name)}</a></td><td>{len(stops)}</td><td class="t">{esc(time_range(stops)[0])}～{esc(time_range(stops)[1])}</td></tr>'
        for name, stops in per_city
    )
    url = f"{SITE}{quote(TODAY_DIR)}/"
    title = "台北市今天有垃圾車嗎？今天、明天收運狀態與時間｜台北倒垃圾"
    desc = (f"台北市今天有垃圾車嗎？依台北時間自動顯示今天、明天有沒有收垃圾、廚餘與資源回收（平面類／立體類），"
            f"全市 12 區 {len(all_stops):,} 個清運點表定 {first}～{last}。週三、週日停收。")
    body = f"""<p class="crumb"><a href="../">台北市</a> › 今天有垃圾車嗎</p>
<h1>台北市今天有垃圾車嗎？</h1>
<p class="lead">台北市垃圾車每週一、二、四、五、六收運，週三、週日停收。下方依台北時間自動顯示今天和明天的狀態；全市 12 區 {len(all_stops):,} 個清運點，表定 {esc(first)}～{esc(last)}。</p>
{TODAY}{overnight_note(last)}
<p id="tomorrow" class="today" role="status" hidden></p>
<a class="cta" href="../">{icon("truck")}查我家清運點的下一班倒數</a>
<h2>一週收運表</h2>
<table class="week"><thead><tr><th>星期</th><th>一般垃圾</th><th>廚餘</th><th>資源回收</th></tr></thead><tbody>{"".join(rows)}</tbody></table>
<h2>各區表定收運時間</h2>
<table><thead><tr><th>行政區</th><th>清運點</th><th>表定時間</th></tr></thead><tbody>{city_rows}</tbody></table>
<h2>颱風、連假也會收嗎？</h2>
<p class="lead">颱風、春節、國定假日等特殊情況可能調整收運，請以<a href="https://www.dep.gov.taipei/" rel="noopener">臺北市政府環境保護局公告</a>為準。本站顯示的是表定時間，不是車輛即時位置。</p>
{source_line(updated)}"""
    faq = {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": [
            {"@type": "Question", "name": "台北市今天有垃圾車嗎？",
             "acceptedAnswer": {"@type": "Answer", "text": f"台北市垃圾車每週一、二、四、五、六收運，週三、週日停收；各清運點表定 {first}～{last} 抵達。"}},
            {"@type": "Question", "name": "台北市資源回收哪天收什麼？",
             "acceptedAnswer": {"@type": "Answer", "text": "週一、五收平面類（紙類、衣物），週二、四、六收立體類（瓶罐、容器），週三、週日停收。"}},
            {"@type": "Question", "name": "颱風天或連假台北市有垃圾車嗎？",
             "acceptedAnswer": {"@type": "Answer", "text": "颱風、春節、國定假日等特殊情況可能調整收運，請以臺北市政府環境保護局公告為準。"}},
        ],
    }
    ld = [breadcrumbs([("台北市垃圾車時間查詢", SITE), ("今天有垃圾車嗎", url)]), faq, webpage_ld(title, url, updated)]
    out = ROOT / TODAY_DIR / "index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(page(title, desc, url, 1, body, ld, page_attrs(all_stops)), "utf-8")
    return url


def build_lang_pages():
    """由 index.html 產生 /en/ /vi/ /id/：靜態文字在此翻譯（利於搜尋引擎），動態文字由內嵌字典經 t() 翻譯。"""
    i18n = json.loads((ROOT / "scripts/i18n.json").read_text("utf-8"))
    src = (ROOT / "index.html").read_text("utf-8")
    norm = lambda s: re.sub(r"\s+", " ", s).strip()
    script_at = src.index("<script>\nconst storage")
    # 每個 t("...") 都要有翻譯，缺一個就讓建置失敗
    js_keys = {json.loads('"' + k + '"') for k in re.findall(r'\bt\("((?:[^"\\]|\\.)*)"', src[script_at:])}
    dynamic = [m.group(0) for m in re.finditer(r'(?<![\w.])t\((?!"|zh,)[^)]{0,40}', src[script_at:])]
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
        url = f"{SITE}{lang}/"
        head = head.replace('<html lang="zh-Hant-TW">', f'<html lang="{meta["html_lang"]}">', 1)
        head = head.replace('<meta charset="UTF-8">', '<meta charset="UTF-8">\n<base href="../">', 1)
        head = re.sub(r"<title>.*?</title>", lambda m: f"<title>{esc(meta['title'])}</title>", head, count=1, flags=re.S)
        head = re.sub(r'<meta name="keywords"[^>]*>\n', "", head)
        for attr, value in [('name="description"', meta["description"]), ('property="og:title"', meta["title"]),
                            ('property="og:description"', meta["og_description"]), ('name="twitter:title"', meta["title"]),
                            ('name="twitter:description"', meta["og_description"]), ('property="og:locale"', meta["og_locale"]),
                            ('property="og:url"', url), ('property="og:image:alt"', meta["title"]),
                            ('name="apple-mobile-web-app-title"', d["台北倒垃圾"])]:
            head = re.sub(rf'(<meta {attr} content=")[^"]*(")', lambda m: m.group(1) + esc(value) + m.group(2), head)
        head = head.replace(f'<link rel="canonical" href="{SITE}">', f'<link rel="canonical" href="{url}">', 1)
        head = head.replace('"inLanguage": "zh-Hant-TW"', f'"inLanguage": "{meta["html_lang"]}"').replace(f'"url": "{SITE}"', f'"url": "{url}"')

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
        out.write_text(head + body + script, "utf-8")
        urls.append(url)
    return urls


if __name__ == "__main__":
    main()

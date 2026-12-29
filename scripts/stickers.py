"""Shared opt-in LINE sticker previews for the lookup and truck album pages."""

from html import escape
import json
from urllib.parse import urlencode

import trucks

STORE = "https://store.line.me/stickershop/product/39010232/zh-Hant"
# In the order of the original LINE pack. Each name points to a poster and a finite animation.
SAMPLES = {
    "taipei": "垃圾車來了", "morning": "早安", "keelung": "收到！", "miaoli": "謝謝你",
    "kaohsiung": "在路上了", "wait": "等等我！", "taoyuan": "愛你喔", "cheer": "加油！",
    "chiayi-county": "辛苦了", "chiayi-city": "吃飯囉！", "taichung": "喝飲料嗎？", "yunlin": "哈哈哈",
    "tainan": "太棒了！", "hsinchu-county": "事事如意", "new-taipei": "祝你順利", "hsinchu-city": "忙翻了",
    "yilan": "衝啊！", "kinmen": "我到家了", "hualien": "軟爛中～", "sorry": "對不起",
    "lienchiang": "嗚嗚嗚", "penghu": "哼！", "taitung": "掰掰～", "night": "晚安",
}
TAIPEI_VARIANTS = {"morning", "wait", "cheer", "sorry"}


def preview(asset, name, up):
    path = f"assets/stickers/{name}"
    return (f'<img src="{up}{asset(path + ".webp")}" data-motion="{up}{asset(path + "-motion.webp")}" '
            f'alt="{SAMPLES[name]}" width="192" height="162" loading="lazy" decoding="async">')


def banner(asset, slug="", up=""):
    # The translated Taipei homepage is also the fallback for a city without a sticker.
    story = next((key for key, scene in SCENES.items() if slug in pair(scene)), "family")
    scene = SCENES[story]
    samples = sorted(pair(scene), key=lambda name: name != slug)
    headline = "今天換誰倒垃圾？"
    tagline = "丟張 LINE 貼圖到家庭群組，最後回的人去倒！"
    if story != "family":
        headline = "".join(scene["headline"])
        tagline = " × ".join(truck_name(name) for name in samples) + "・LINE 動態貼圖"
    return f"""<div class="sticker-promo" id="stickers" data-nosnippet>
    <div class="sticker-art" lang="zh-Hant">
      {preview(asset, samples[0], up)}
      {preview(asset, samples[1], up)}
    </div>
    <div class="sticker-copy">
      <strong data-i18n>{headline}</strong>
      <span data-i18n>{tagline}</span>
    </div>
    <div class="sticker-actions">
      <button type="button" class="sticker-play" hidden>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M4 2a1 1 0 0 1 1.5-.8l9 6a1 1 0 0 1 0 1.6l-9 6A1 1 0 0 1 4 14z"/></svg>
        <span data-i18n>試播</span>
      </button>
      <a class="sticker-stories" href="{up}{route(story)}" target="_blank" rel="noopener" data-i18n>貼圖小劇場</a>
      <a class="sticker-store" href="{STORE}" target="_blank" rel="noopener noreferrer" title="到 LINE STORE 看《跟著垃圾車逛台灣》全套 24 張動態貼圖" data-i18n>看 24 張貼圖</a>
    </div>
  </div>
  <div class="support-note" data-nosnippet>
    <p>
      <span data-i18n>謝謝你使用這個免費小工具！</span>
      <span data-i18n>喜歡的話，歡迎支持我們繼續更新班表和地圖。</span>
    </p>
    <a href="https://sectools.tw/support" target="_blank" rel="noopener noreferrer">
      <svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h14v6a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6ZM17 10h2a3 3 0 0 1 0 6h-2M6 5V3m4 2V2m4 3V3"/></svg>
      <span data-i18n>小額贊助</span>
    </a>
  </div>"""


# Two real stickers and one punchline per conversation.
SCENES = {
    "family": {
        "tab": "家庭群組", "group": "相親相愛一家人 (4)",
        "headline": ("我媽催我倒垃圾，", "我回她一台車。"),
        "opening": ("媽", "快！我聽到音樂了", "taipei", "18:32"),
        "reply": ("wait", "18:32"),
        "ending": ("爸", "那是隔壁小孩在練鋼琴啦", "18:33"),
        "share": "今天換誰倒垃圾？最後回的人去倒！",
    },
    "drinks": {
        "tab": "揪喝手搖", "group": "明天開始戒糖 (3)",
        "headline": ("說好不喝手搖，", "直到第二杯半價。"),
        "opening": ("阿哲", "隔壁那家今天第二杯半價", "taichung", "14:05"),
        "reply": ("kaohsiung", "14:05"),
        "ending": ("小安", "你昨天不是說要戒？", "14:06"),
        "share": "有人要一起湊第二杯半價嗎？",
    },
    "home": {
        "tab": "報平安", "group": "媽媽",
        "headline": ("我說到家了，", "她才肯睡。"),
        "opening": ("媽", "第一天上班，別緊張喔", "new-taipei", "07:48"),
        "reply": ("kinmen", "22:16"),
        "ending": ("媽", "好，那我去睡了。", "22:17"),
        "share": "媽，我到家了。妳也早點睡喔！",
    },
    "dinner": {
        "tab": "回家吃飯", "group": "嘉義老家 (5)",
        "headline": ("媽說隨便吃，", "結果像在辦桌。"),
        "opening": ("媽", "回來吃火雞肉飯，沒煮什麼", "chiayi-city", "17:56"),
        "reply": ("chiayi-county", "17:57"),
        "ending": ("爸", "幫忙搬張桌子，菜放不下", "17:58"),
        "share": "媽每次都說沒煮什麼，結果一桌都是我愛吃的。",
    },
    "sunrise": {
        "tab": "假日賴床", "group": "早起看日出 (3)",
        "headline": ("爸傳來日出，", "我睡到日落。"),
        "opening": ("爸", "七星潭的日出，拍給你看", "morning", "05:43"),
        "reply": ("hualien", "16:58"),
        "ending": ("爸", "醒啦？剛好陪我去吃晚餐", "16:59"),
        "share": "你的早安圖我收到了，晚餐要吃什麼？",
    },
    "berries": {
        "tab": "幫忙代買", "group": "大湖草莓團 (8)",
        "headline": ("說好只買一盒，", "一個人一盒。"),
        "opening": ("小安", "去大湖幫我帶一盒草莓就好", "miaoli", "10:12"),
        "reply": ("keelung", "10:13"),
        "ending": ("小安", "我媽那邊的六盒也拜託了", "10:14"),
        "share": "要買草莓的現在喊，這次真的最後一次統計了！",
    },
    "overtime": {
        "tab": "加班宵夜", "group": "竹科宵夜團 (6)",
        "headline": ("我幫同事加油，", "他要我加蛋。"),
        "opening": ("阿哲", "還走不開，晚餐又沒吃到", "hsinchu-city", "20:46"),
        "reply": ("cheer", "20:47"),
        "ending": ("阿哲", "幫我買炒飯，加顆蛋就好", "20:47"),
        "share": "今天也辛苦了，宵夜要不要加顆蛋？",
    },
    "greetings": {
        "tab": "過年拜年", "group": "相親相愛一家人 (4)",
        "headline": ("媽說人回來就好，", "手上卻沒空過。"),
        "opening": ("媽", "新埔柿餅放你袋子了", "hsinchu-county", "09:06"),
        "reply": ("taoyuan", "09:07"),
        "ending": ("媽", "盒子別丟，紅包藏在下面", "09:08"),
        "share": "新的一年，祝你柿柿如意！",
    },
    "roadtrip": {
        "tab": "出遊塞車", "group": "宜蘭一日遊 (4)",
        "headline": ("為了避開車潮，", "大家都五點出門。"),
        "opening": ("阿哲", "現在出發去宜蘭一定不塞", "yilan", "05:00"),
        "reply": ("yunlin", "05:42"),
        "ending": ("小安", "雪隧口的大家都這麼想", "05:43"),
        "share": "下次去宜蘭，我們還要五點出門嗎？",
    },
    "ice": {
        "tab": "偷吃一口", "group": "小安",
        "headline": ("說好只吃一口，", "沒說多大一口。"),
        "opening": ("小安", "你的仙人掌冰，我吃了一口", "sorry", "15:21"),
        "reply": ("penghu", "15:22"),
        "ending": ("小安", "甜筒還在，真的", "15:22"),
        "share": "下次去澎湖，仙人掌冰要一人一支。",
    },
    "goodbye": {
        "tab": "車站送別", "group": "小安",
        "headline": ("才剛說完掰掰，", "就開始想你。"),
        "opening": ("小安", "下次再來台東玩，我去接你", "taitung", "16:04"),
        "reply": ("lienchiang", "16:05"),
        "ending": ("小安", "往窗外看，我還在月台上", "16:05"),
        "share": "才剛說完掰掰，就想約下一次了。",
    },
    "breakfast": {
        "tab": "台南早餐", "group": "明天吃什麼 (3)",
        "headline": ("台南朋友的早點，", "比我睡覺還早。"),
        "opening": ("阿哲", "約到你想吃的那家牛肉湯了", "tainan", "23:58"),
        "reply": ("night", "23:59"),
        "ending": ("阿哲", "先別睡，四點半要出門喔", "00:01"),
        "share": "明天的台南牛肉湯，算早餐還是宵夜？",
    },
}


def pair(scene):
    return scene["opening"][2], scene["reply"][0]


def route(key):
    # The original landing page doubles as episode one.
    return "stickers/" if key == "family" else f"stickers/{key}/"


def city_key(name):
    return "taipei" if name in TAIPEI_VARIANTS else name


def truck_name(name):
    from album import THEMES
    from regions import NAMES
    slug = city_key(name)
    if slug == "night":
        return "SecTools.tw 夜巡號"
    city = NAMES["" if slug == "taipei" else slug]
    if slug == "lienchiang":
        city = "馬祖"
    elif city[:2] not in ("新竹", "嘉義"):
        city = city[:-1]
    return city + THEMES[slug][0]


def landscape(scene):
    return next(("" if name == "taipei" else name for name in pair(scene)
                 if name not in TAIPEI_VARIANTS and name != "night"), "")


ICONS = {
    "prev": '<path d="m14 6-6 6 6 6"/>',
    "next": '<path d="m10 6 6 6-6 6"/>',
    "grid": '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
    "line": '<path d="M21 11c0 4.5-4.5 7.7-10 7.7L6 21l.6-3.6C4 16 2 13.8 2 11c0-4.5 4.3-8 9.5-8S21 6.5 21 11Z"/><path d="M7.5 11h.2m3.7 0h.2m3.7 0h.2"/>',
    "play": '<path fill="currentColor" d="m6 4 13 8-13 8z"/>',
    "shop": '<path d="M4 8h16l1 13H3zM8 10V7a4 4 0 0 1 8 0v3"/>',
}


def icon(name):
    return f'<svg class="ic" aria-hidden="true" viewBox="0 0 24 24">{ICONS[name]}</svg>'


def avatar(name):
    # Drawn portraits keep the sample chats independent of external profiles.
    color, hair, extra = {
        "媽": ("#ffc8ac", "M6 29Q1 6 20 6T34 29H6", '<path d="M10 17Q16 17 19 10Q23 16 30 17L26 8H14Z"/>'),
        "爸": ("#a4d9cc", "M10 18V8Q19 11 26 6L30 10V18Z", '<g fill="none" stroke="#453d35" stroke-width="1.5"><circle cx="15" cy="21" r="4"/><circle cx="25" cy="21" r="4"/><path d="M19 21h2"/></g>'),
        "阿哲": ("#ffd887", "M9 20 7 7l5 2 6-4 11 4 2 11Z", '<path d="M10 16Q20 20 30 13L22 9Z"/>'),
        "小安": ("#cabfec", "M8 31Q2 10 20 8q18 2 12 23Z", '<circle cx="20" cy="8" r="6"/><path d="M10 17h20l-6-6H14Z"/>'),
    }[name]
    return f"""<svg class="avatar" aria-hidden="true" viewBox="0 0 40 40" fill="#453d35">
        <circle cx="20" cy="20" r="20" fill="{color}"/><path d="{hair}"/>
        <path d="M8 36Q19 21 32 36Q20 44 8 36" fill="white"/>
        <circle cx="20" cy="21" r="11" fill="#ffdfbe"/>{extra}
        <circle cx="15" cy="21" r="1.1"/><circle cx="25" cy="21" r="1.1"/>
        <path d="M17 25q3 3 6 0" stroke="#af5947" stroke-width="1.4" fill="none" stroke-linecap="round"/>
      </svg>"""


def chat(asset, scene, up):
    author, opening, first, start = scene["opening"]
    second, answer = scene["reply"]
    who, ending, end = scene["ending"]

    def sticker(name):
        return (f'<button class="sample" type="button" aria-label="試播「{SAMPLES[name]}」" disabled>'
                f'{preview(asset, name, up)}</button>')

    return f"""<section class="chat" aria-label="{scene['group']}的模擬對話">
    <div class="chat-bar">
      <h2>{scene['group']}</h2>
      <button type="button" class="play" hidden>{icon('play')}<span>試播</span></button>
    </div>
    <div class="messages">
      <div class="incoming">
        {avatar(author)}
        <div><b>{author}</b><p>{opening}</p><div class="line">{sticker(first)}<time>{start}</time></div></div>
      </div>
      <div class="line outgoing"><time aria-label="我在 {answer} 回覆">已讀<br>{answer}</time>{sticker(second)}</div>
      <div class="incoming">
        {avatar(who)}
        <div><b>{who}</b><div class="line"><p>{ending}</p><time>{end}</time></div></div>
      </div>
    </div>
    <div class="notice" role="status"></div>
  </section>"""


def cast(scene):
    """Names of the illustrated vehicles, in speaking order, without duplicate Taipei links."""
    return list(dict.fromkeys(city_key(name) for name in pair(scene)))


def listing(asset, up, current):
    from regions import NAMES
    links = []
    for number, (key, scene) in enumerate(SCENES.items(), 1):
        samples = "".join(
            f'<img width="192" height="162" loading="lazy" decoding="async" '
            f'src="{up}{asset("assets/stickers/" + name + ".webp")}" alt="{SAMPLES[name]}">'
            for name in pair(scene))
        active = ' aria-current="page"' if key == current else ""
        names = " · ".join(NAMES.get("" if name == "taipei" else name, "隱藏款") for name in cast(scene))
        links.append(f"""<a data-story="{key}" href="{up}{route(key)}"{active}>
        <span class="episode-label"><small>{number:02}</small>{scene["tab"]}</span>
        <span class="posters">{samples}</span>
        <span class="cast-label">{names}</span>
      </a>""")
    return "".join(links)


def story_page(site, asset, key, index):
    from regions import NAMES

    scene = SCENES[key]
    keys = list(SCENES)
    up = "../" if key == "family" else "../../"
    url = site + route(key)
    previous, following = keys[index - 1], keys[(index + 1) % len(keys)]
    first, second = pair(scene)
    heading, punch = scene["headline"]
    names = " × ".join(truck_name(n) for n in cast(scene))
    title = f'{scene["tab"]}｜{names} LINE 動態貼圖小劇場'
    desc = (f'{heading}{punch}看{truck_name(first)}傳「{SAMPLES[first]}」，'
            f'{truck_name(second)}回「{SAMPLES[second]}」。試播這段對話，或分享到 LINE 給親友。')
    if key == "family":
        title = "垃圾車貼圖小劇場｜跟著垃圾車逛台灣・24 張 LINE 動態貼圖"
        desc = "台北小籠包號催你倒垃圾，台中珍奶號揪你喝手搖。從家庭群組到下班宵夜，12 段日常對話，點選試播全套 24 張 LINE 動態貼圖。"
    image = site + f"assets/postcards/stickers-{key}.png"
    share = "https://social-plugins.line.me/lineit/share?" + urlencode({"url": url, "text": scene["share"]})
    cards, places = [], []
    for name in cast(scene):
        if name == "night":
            cards.append(f'<a href="{up}trucks/#bonus">{truck_name(name)}</a>')
        else:
            cards.append(f'<a href="{up}trucks/{name}/">{truck_name(name)}</a>')
            places.append("" if name == "taipei" else name)
    lookups = "".join(f'<a href="{up}{slug + "/" if slug else ""}">{NAMES[slug]}垃圾車時間</a>' for slug in places)
    schema = [{"@context": "https://schema.org", "@type": "WebPage", "url": url, "name": title,
               "description": desc, "image": image, "inLanguage": "zh-Hant-TW",
               "about": [{"@type": "Thing", "name": truck_name(n)} for n in cast(scene)]}]
    if key == "family":
        schema[0]["mainEntity"] = {
            "@type": "ItemList", "name": "貼圖小劇場", "numberOfItems": len(keys),
            "itemListElement": [{"@type": "ListItem", "position": i, "name": SCENES[k]["tab"],
                                 "url": site + route(k)} for i, k in enumerate(keys, 1)]}
    else:
        schema.append({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "貼圖小劇場", "item": site + route("family")},
            {"@type": "ListItem", "position": 2, "name": scene["tab"], "item": url}]})
    return f"""<!DOCTYPE html>
<html lang="zh-Hant-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)}</title>
<meta name="description" content="{escape(desc)}">
<meta name="theme-color" content="#fffaf0">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:locale" content="zh_TW">
<meta property="og:title" content="{escape(title)}">
<meta property="og:description" content="{escape(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{names} ‧ {SAMPLES[first]}、{SAMPLES[second]}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="{image}">
<link rel="icon" href="{up}assets/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="{up}{asset("assets/stories.css")}">
<script type="application/ld+json">{json.dumps(schema, ensure_ascii=False)}</script>
<script src="{up}{asset("assets/stories.js")}" defer></script>
</head>
<body>
<header>
  <a class="brand" href="{up}stickers/"><img src="{up}assets/icon.svg" width="34" height="34" alt="">貼圖小劇場</a>
  <nav aria-label="網站導覽"><a href="{up}trucks/">小車圖鑑</a><a href="{up}">查垃圾車時間</a></nav>
</header>
<main>
  <article class="scene" id="{key}">
    <nav class="pager" aria-label="切換聊天情境">
      <a class="prev" rel="prev" href="{up}{route(previous)}" aria-label="上一集，{SCENES[previous]['tab']}">{icon('prev')}</a>
      <span><small>{index + 1:02} / {len(keys)}</small>{scene["tab"]}</span>
      <a class="next" rel="next" href="{up}{route(following)}" aria-label="下一集，{SCENES[following]['tab']}">{icon('next')}</a>
      <a class="all" href="#episodes">{icon('grid')}全部情境</a>
    </nav>
    <div class="lead">
      <h1>{heading}<br><em>{punch}</em></h1>
      <p>《跟著垃圾車逛台灣》全套 24 張 LINE 動態貼圖</p>
    </div>
    {chat(asset, scene, up)}
    <div class="purchase">
      <div class="actions">
        <a class="shop" href="{STORE}" target="_blank" rel="noopener noreferrer">{icon("shop")}到 LINE STORE 購買</a>
        <a class="share" href="{escape(share)}" target="_blank" rel="noopener noreferrer">{icon("line")}分享到 LINE</a>
      </div>
      <nav class="cast" aria-label="本集小車圖鑑"><span>本集小車</span>{"".join(cards)}</nav>
    </div>
  </article>
  <section id="episodes" tabindex="-1" aria-labelledby="list-heading">
    <h2 id="list-heading">今天想傳哪一張？</h2>
    <p>選一段對話，點貼圖看它動起來。</p>
    <nav class="episodes" aria-label="全部 {len(keys)} 集">{listing(asset, up, key)}</nav>
  </section>
</main>
{trucks.skyline(landscape(scene))}
<footer>
  {lookups}
  <a href="{up}privacy/">隱私權聲明</a>
  <a href="https://sectools.tw/support" target="_blank" rel="noopener noreferrer">小額贊助</a>
</footer>
</body>
</html>
"""


def build(root, site, asset):
    if sorted(name for scene in SCENES.values() for name in pair(scene)) != sorted(SAMPLES):
        raise ValueError("Each sticker must appear in exactly one conversation")
    urls = {}
    for i, key in enumerate(SCENES):
        target = root / route(key) / "index.html"
        target.parent.mkdir(exist_ok=True)
        target.write_text(story_page(site, asset, key, i), "utf-8")
        urls[site + route(key)] = "2026-12-29"
    return urls

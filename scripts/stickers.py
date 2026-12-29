"""Shared opt-in LINE sticker previews for the lookup and truck album pages."""

STORE = "https://store.line.me/stickershop/product/39010232/zh-Hant"
SAMPLES = {
    "taipei": "垃圾車來了",
    "new-taipei": "祝你順利",
    "taichung": "喝飲料嗎？",
    "kaohsiung": "在路上了",
    "kinmen": "我到家了",
    "wait": "等等我！",
}


def preview(asset, name, up):
    path = f"assets/stickers/{name}"
    return (f'<img src="{up}{asset(path + ".webp")}" data-motion="{up}{asset(path + "-motion.webp")}" '
            f'alt="{SAMPLES[name]}" width="192" height="162" loading="lazy" decoding="async">')


def banner(asset, slug="", up=""):
    local = slug if slug in SAMPLES else "taipei"
    return f"""<div class="sticker-promo" id="stickers" data-nosnippet>
    <div class="sticker-art" lang="zh-Hant">
      {preview(asset, local, up)}
      {preview(asset, "wait", up)}
    </div>
    <div class="sticker-copy">
      <strong data-i18n>今天換誰倒垃圾？</strong>
      <span data-i18n>丟張 LINE 貼圖到家庭群組，最後回的人去倒！</span>
    </div>
    <div class="sticker-actions">
      <button type="button" class="sticker-play" hidden>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M4 2a1 1 0 0 1 1.5-.8l9 6a1 1 0 0 1 0 1.6l-9 6A1 1 0 0 1 4 14z"/></svg>
        <span data-i18n>試播</span>
      </button>
      <a class="sticker-stories" href="{up}stickers/" target="_blank" rel="noopener" data-i18n>貼圖小劇場</a>
      <a class="sticker-store" href="{STORE}" target="_blank" rel="noopener noreferrer" title="到 LINE STORE 看《跟著垃圾車逛台灣》全套 24 張動態貼圖" data-i18n>看 24 張貼圖</a>
    </div>
  </div>
  <div class="support-note" data-nosnippet>
    <p>
      <span data-i18n>網站免費開放，更新班表、維護地圖都需要時間。</span>
      <span data-i18n>如果這裡讓你少追了幾次垃圾車，歡迎請我們喝杯咖啡。</span>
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
}

ICONS = {
    "family": '<path d="M3 10 12 3l9 7v10H3zM9 20v-7h6v7"/>',
    "drinks": '<path d="M4 7h16M6 7l1.5 14h9L18 7m-6 0 2-5h3M7 12q3-2 5 0t5 0"/>',
    "home": '<path d="M12 21 3.7 12.5C-1.4 6.8 6.6-.7 12 5.8 17.4-.7 25.4 6.8 20.3 12.5Z"/>',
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


def chat(asset, scene):
    author, opening, first, start = scene["opening"]
    second, answer = scene["reply"]
    who, ending, end = scene["ending"]

    def sticker(name):
        return (f'<button class="sample" type="button" aria-label="試播「{SAMPLES[name]}」" disabled>'
                f'{preview(asset, name, "../")}</button>')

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


def build(root, site, asset):
    from html import escape
    from urllib.parse import urlencode
    import trucks

    url = site + "stickers/"
    title = "貼圖小劇場｜跟著垃圾車逛台灣・24 張 LINE 動態貼圖"
    desc = "家庭群組催倒垃圾、朋友揪喝手搖、回家報平安。到貼圖小劇場試播 6 張垃圾車動態貼圖，或到 LINE STORE 看全套 24 張。"
    tabs, stories = [], []
    for key, scene in SCENES.items():
        tabs.append(f'<a href="#{key}">{icon(key)}{scene["tab"]}</a>')
        heading, punch = scene["headline"]
        share = "https://social-plugins.line.me/lineit/share?" + urlencode({"url": url + "#" + key, "text": scene["share"]})
        stories.append(f"""<div class="scene" id="{key}">
  <div class="lead">
    <h2>{heading}<br><em>{punch}</em></h2>
    <p>《跟著垃圾車逛台灣》全套 24 張 LINE 動態貼圖</p>
  </div>
  {chat(asset, scene)}
  <div class="actions">
    <a class="shop" href="{STORE}" target="_blank" rel="noopener noreferrer">{icon("shop")}到 LINE STORE 購買</a>
    <a class="share" href="{escape(share)}" target="_blank" rel="noopener noreferrer">{icon("line")}分享到 LINE</a>
  </div>
</div>""")
    target = root / "stickers/index.html"
    target.parent.mkdir(exist_ok=True)
    target.write_text(f"""<!DOCTYPE html>
<html lang="zh-Hant-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta name="theme-color" content="#fffaf0">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:locale" content="zh_TW">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{site}assets/postcards/stickers.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="垃圾車來了、等等我、喝飲料嗎、在路上了、祝你順利、我到家了，六張小車貼圖">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="../assets/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="../{asset('assets/stories.css')}">
<script src="../{asset('assets/stories.js')}" defer></script>
</head>
<body>
<header>
  <h1><img src="../assets/icon.svg" width="34" height="34" alt="">貼圖小劇場</h1>
  <nav aria-label="網站導覽"><a href="../trucks/">小車圖鑑</a><a href="../">查垃圾車時間</a></nav>
</header>
<main>
  <nav class="tabs" aria-label="切換聊天情境">{"".join(tabs)}</nav>
  {"".join(stories)}
</main>
{trucks.skyline("")}
<footer>
  <a href="../privacy/">隱私權聲明</a>
  <a href="https://sectools.tw/support" target="_blank" rel="noopener noreferrer">小額贊助</a>
</footer>
</body>
</html>
""", "utf-8")
    return {url: "2026-12-29"}

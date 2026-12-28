"""Build the truck album and the public postcard page for each city."""
import regions
import stickers
import trucks


# Album order also determines the numbers printed on the postcards.
THEMES = {
    "taipei": ("小籠包號", "台北 101", "蒸籠冒出第一縷白煙，小車就從巷口出發。抬頭找找，今天的 101 有沒有躲進雲裡？"),
    "new-taipei": ("天燈號", "九份山城", "從平溪帶來一盞天燈，沿山路轉進九份。天色剛暗，整條石階都亮起紅燈籠。"),
    "keelung": ("小船長號", "基隆港", "戴好船長帽，跟著港邊的起重機點點頭。汽笛一響，小車也用音樂回了聲早安。"),
    "taoyuan": ("水蜜桃號", "桃園機場", "車頂載著拉拉山的水蜜桃，頭上飛過一架大飛機。今天的桃子也想去旅行。"),
    "hsinchu-city": ("小風車號", "東門城", "繞著東門城兜一圈，風城的風把車頂的小風車轉得飛快。"),
    "hsinchu-county": ("柿子號", "內灣吊橋", "在新埔曬足了太陽，橘紅的柿子搭上小車，到內灣吊橋邊聽油羅溪的水聲。"),
    "yilan": ("三星蔥號", "龜山島", "帶一把三星蔥穿過蘭陽平原。蔥尖順著海風一彎，指向海上的大烏龜。"),
    "miaoli": ("草莓號", "龍騰斷橋", "大湖草莓坐上車頂，跟著舊山線慢慢走。前面那幾座紅磚橋墩，和草莓一樣紅。"),
    "taichung": ("珍奶號", "臺中國家歌劇院", "載一杯珍奶到歌劇院，沿著彎彎的牆面唱首歌。杯底的珍珠也跟著節拍跳。"),
    "yunlin": ("花生號", "北港朝天宮", "從田裡一路開進北港老街，聞到花生糖的香味，就知道離朝天宮不遠了。"),
    "chiayi-city": ("火雞肉飯號", "射日塔", "把剛淋好油蔥的火雞肉飯放穩，往嘉義公園出發。抬頭看，射日塔把藍天切成兩半。"),
    "chiayi-county": ("高山茶號", "阿里山森林鐵路", "茶香從山坡飄過來，紅色小火車也從杉林裡探出頭。兩台小車在彎道打了個照面。"),
    "tainan": ("芒果號", "赤崁樓", "玉井的芒果曬得金黃，赤崁樓的屋瓦也染上夕陽。小車放慢速度，想多看一眼。"),
    "kaohsiung": ("貨櫃號", "高雄 85 大樓", "一格一格疊好彩色貨櫃，沿著港邊往前開。遠方的 85 大樓像個大大的「高」字。"),
    "hualien": ("麻糬號", "清水斷崖", "一邊是山，一邊是太平洋。車頂的兩顆小麻糬擠在一起，沿途都捨不得眨眼。"),
    "taitung": ("熱氣球號", "鹿野高台", "清早的草地上，熱氣球一顆顆鼓了起來。小車選了一顆紅黃相間的，帶著它去兜風。"),
    "penghu": ("仙人掌號", "雙心石滬", "等潮水退下，七美岸邊就露出兩顆相連的心。小車頂著仙人掌，停下來數海浪。"),
    "kinmen": ("燕尾號", "閩南古厝與風獅爺", "把古厝翹翹的燕尾屋脊戴在頭上，小車經過村口時，風獅爺忍不住多看了兩眼。"),
    "lienchiang": ("浪花號", "東引燈塔", "循著海鳥飛過的方向，找到白色的東引燈塔。浪花跳上車頂，也想一起去環島。"),
}


TITLE = "跟著垃圾車逛台灣"
BADGES = {
    "啟程": ("出發囉", "收集第一台小車", "#317457", "M4 20V4m0 1c6-4 9 4 16 0v10c-7 4-10-4-16 0"),
    "北部": ("北部探險家", "集齊北部小車", "#236783", "M3 21h18m-12 0V17l-2-4h10l-2 4v4M8 12 6 8h12l-2 4M9 7 8 4h8l-1 3M12 1v3"),
    "中部": ("中部漫遊家", "集齊中部小車", "#a75834", "M2 19 10 5l8 14H2Zm10-11 4-3 6 14h-4M7 11l3 2 3-2"),
    "南部": ("南方追日人", "集齊南部小車", "#ac5621", "M3 16h18M6 16a6 6 0 0 1 12 0M12 3v3M3 7l2 2m16-2-2 2M7 20h10"),
    "東部與離島": ("東岸跳島王", "集齊東部與離島小車", "#196e72", "M12 3 5 13h7zm3 3 4 7h-4zM3 16h18l-4 4H7z"),
    "環島": ("環島收藏家", "集齊所有小車", "#ab3f49", "m12 3 3 6 6 .8-4.5 4.5 1 6.2-5.5-3-5.5 3 1-6.2L3 9.8 9 9Z"),
}
ICONS = {
    "share": "M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M12 15V3m-5 5 5-5 5 5",
    "check": "m4 12 5 5L20 6",
    "close": "m6 6 12 12M6 18 18 6",
    "next": "m9 5 7 7-7 7",
    "prev": "m15 5-7 7 7 7",
    "pin": "M12 22s8-7.5 8-13a8 8 0 0 0-16 0c0 5.5 8 13 8 13Zm3-13a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
    "stamp": "M4 21h16M3 17v-2c0-2 2-3 4-3h2c1-3-1-4-1-6a4 4 0 1 1 8 0c0 2-2 3-1 6h2c2 0 4 1 4 3v2Z",
    "copy": "M9 8h11v13H9zM5 16H4V3h11v1",
    "download": "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
    "zoom": "M17 17l4 4M19 11a8 8 0 1 0-16 0 8 8 0 1 0 16 0M7 11h8m-4-4v8",
    "book": "M3 5q4-2 9 1 5-3 9-1v14q-4-2-9 1-5-3-9-1ZM12 6v14",
    "moon": "M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14ZM17 3v6m-3-3h6",
}


def icon(name):
    return regions.menu_icon(ICONS[name])


def key(slug):
    return slug if slug != "taipei" else ""


def badge(group):
    _, _, ink, shape = BADGES[group]
    return (f'<span class="seal" data-medal="{group}" style="--ink:{ink}" aria-hidden="true">'
            f'{regions.menu_icon(shape)}</span>')


def cover():
    """Artwork for the album cover, in layers so the main trucks can move independently."""
    def town(slug, x, y, size):
        return f'<g style="{trucks.colors(trucks.THEMES[slug])}">{trucks.landmark(slug, x, y, size)}</g>'

    def truck(slug, x, size):
        return f'<g transform="translate({x} 233) scale({size}) translate(-72 -132)">{trucks.vehicle(slug)}</g>'

    return f"""<svg class="tour" viewBox="0 0 680 260" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="496" cy="84" r="51" fill="#ffd471"/>
      <path fill="#d9ebea" d="M8 115q0-14 14-14a21 21 0 0 1 41-3q20 0 20 17ZM346 61q0-15 18-15a24 24 0 0 1 46-4q22 0 22 19zM563 91q0-10 10-10 15-33 36-3 14 0 14 13z"/>
      <path fill="none" stroke="#438474" stroke-width="3" d="M30 46q9-3 15 7 2-11 12-11m85 14q7-6 14 2 2-10 11-10M493 24q8-6 15 3 3-10 13-9"/>
      <path fill="#c7e2d6" d="M10 202Q95 106 198 154L280 99Q294 90 305 99L373 142Q454 44 539 130T663 210Z"/>
      <path fill="#b1d5ba" d="M5 217Q66 125 190 175T442 161Q588 106 678 213Z"/>
      {town("new-taipei", 101, 67, 1.37)}
      {town("", 244, 15, 1.98)}
      {town("taitung", 523, 6, .82)}
      <path fill="#91bf98" d="M0 213q54-62 176-25t223-8 266 29Z"/>
      <g fill="#619c7d"><rect x="32" y="167" width="28" height="44" rx="14"/><rect x="590" y="122" width="41" height="77" rx="20"/><rect x="633" y="157" width="26" height="49" rx="13"/></g>
      <path d="M46 195v22m564-51v49m0-28 9-10m27 7v35" fill="none" stroke="#457960" stroke-width="5"/>
      <rect y="211" width="678" height="40" rx="20" fill="#dae6d8"/>
      <path stroke="white" d="M17 243H663" stroke-width="3" stroke-dasharray="16 13"/>
      {truck("taichung", 63, 1)}
      {truck("new-taipei", 228, 1.14)}
      {truck("", 411, 1.44)}
      <path fill="#337857" d="M89 82v20a8 6 0 1 0 5 6V90l12 4v-7zM630 58v17a7 5 0 1 0 4 4V65l14-3v10a7 5 0 1 0 4 4V54z"/>
    </svg>"""


def mystery():
    return """<svg class="mystery" aria-hidden="true" viewBox="0 0 260 144" stroke-linejoin="round" stroke-linecap="round">
      <path d="M44 22a17 17 0 1 0 18 20 18 18 0 0 1-18-20Z" fill="#ffda83"/>
      <path d="M215 11q0 9 8 10-8 1-8 10-1-9-9-10 8-1 9-10M18 64l2 6 5 2-5 2-2 6-2-6-5-2 5-2ZM171 27l2 5 5 2-5 2-2 6-2-6-5-2 5-2Z" fill="#ffe1a7"/>
      <path d="M10 129V97h24V84h16v45H8m184-1V99h27V78h17v33h16v18Z" fill="#29516b"/>
      <path d="M12 130h236" stroke="#6396b0" stroke-width="2.5" stroke-dasharray="13 8"/>
      <g fill="#0b172e" stroke="#759db3" stroke-width="2.4">
        <path d="M88 53v-8a11 11 0 0 1 11-11h15a11 11 0 0 1 11 11v8M65 53h89q12 0 12 12v7h27q7 0 11 6l18 23v14H56q-8 0-8-10V68q0-15 17-15Z"/>
        <circle cx="77" cy="116" r="13"/><circle cx="191" cy="116" r="13"/>
      </g>
      <path d="M176 80h15l12 16h-27Z" fill="#26485f"/>
      <path d="M95 75a11 10 0 1 1 18 8q-7 4-7 8m0 10v.2" fill="none" stroke="#ffda83" stroke-width="6"/>
    </svg>"""


def bonus_notice():
    return f"""<button id="bonusNotice" hidden aria-haspopup="dialog">
      {icon('moon')}已解鎖隱藏款，點我開箱{icon('next')}
    </button>"""


def reward():
    return f"""<dialog id="reward" aria-labelledby="rewardTitle">
    <form method="dialog"><h2 id="rewardTitle">隱藏款</h2><button aria-label="關閉">{icon("close")}</button></form>
    <div id="rewardHint">
      {mystery()}
      <h3>最後一班，等你集滿再發車</h3>
      <p>集齊 {len(THEMES)} 個縣市的章，就能解鎖第 {len(THEMES)+1} 台小車和專屬明信片。</p>
      <a id="findNext"><span></span>{icon('next')}</a>
    </div>
    <div id="rewardPrize" hidden>
      <div id="artStatus" role="status">夜巡號正在路上…</div>
      <img id="rewardArt" alt="SecTools.tw 夜巡號載著藍橘標誌工具箱，在月光下巡遊" width="1200" height="630" hidden>
      <h3>SecTools.tw 夜巡號</h3>
      <p>最後一枚章蓋下，街角亮起兩盞小燈。夜巡號載著工具箱來接班，替跑遍台灣的小車們鎖好螺絲，換上新燈泡。</p>
      <div class="actions">
        <a id="saveBonus" download="SecTools.tw-夜巡號.png">{icon('download')}存明信片</a>
        <button id="shareBonus" aria-haspopup="dialog" disabled>{icon('share')}分享挑戰</button>
      </div>
      <a class="lookup" href="https://sectools.tw/tools" target="_blank" rel="noopener noreferrer">逛逛 SecTools.tw 工具箱{icon('next')}</a>
    </div>
  </dialog>"""


def album_page(groups, promo):
    cards = []
    for n, (slug, (name, place, _)) in enumerate(THEMES.items(), 1):
        city = key(slug)
        cards.append(f"""<a class="card" id="{slug}" data-city="{slug}" data-area="{groups[slug]}" href="{slug}/"
         style="--paint:#{trucks.THEMES[city].body}">
      <div class="card-top"><span class="number">No. {n:02}</span><span class="stamp">{icon('check')}已收集</span></div>
      {trucks.hero(city)}
      <div class="caption"><h3>{regions.NAMES[city]}<b>{name}</b></h3><p>{icon('pin')}{place}</p></div>
    </a>""")
    filters = "".join(f'<button data-filter="{group}" aria-pressed="false">{group}</button>' for group in regions.GROUPS)
    return f"""<header class="cover">
    <div class="headline">
      <p class="eyebrow">TAIWAN TRUCK TOUR</p>
      <h1>跟著垃圾車<wbr><span>逛台灣</span></h1>
      <p>找出藏在車頂的家鄉味，<wbr>收集 {len(cards)} 張在地明信片。</p>
    </div>{cover()}
  </header>
  <section class="passport" aria-label="我的集章冊">
    <div class="progress"><h2>我的集章冊 <span><b id="count">0</b> / {len(cards)}</span></h2>
      <progress max="{len(cards)}" value="0" aria-label="已收集的小車"></progress>
    </div>
    <p id="hint">開啟縣市查詢頁，或點小車進去蓋章。</p>
    {bonus_notice()}
    <button id="achievements" aria-haspopup="dialog"><span class="seals">{''.join(map(badge, BADGES))}</span>我的成就{icon('next')}</button>
  </section>
  {promo}
  <section id="collection" aria-label="小車圖鑑">
    <div class="filters" role="group" aria-label="篩選小車" hidden>
      <button data-filter="all" aria-pressed="true">全部</button>{filters}
      <button data-filter="missing" aria-pressed="false">未收集</button>
    </div>
    <span class="sr" role="status" id="matches"></span>
    <div class="cards">{''.join(cards)}
      <button id="bonusCard" aria-haspopup="dialog" hidden>
        <span class="number">No. {len(cards)+1:02} {icon("moon")}</span>
        {mystery()}
        <img alt="" hidden width="260" height="144">
        <b>隱藏款</b>
        <small></small>
      </button>
    </div>
    <p id="complete" hidden>全套小車都收集到了！<button id="showAll">回顧全部小車</button></p>
      <button id="sendCard" aria-haspopup="dialog" hidden>
        <svg viewBox="0 0 160 106" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">
          <g transform="rotate(-9 80 52)" stroke="#316c57" stroke-width="4">
            <rect x="24" y="19" width="112" height="72" rx="7" fill="#fffdf5"/>
            <path fill="#f3eaca" d="M26 87 80 42l54 45q-2 4-7 4H33q-5 0-7-4Z"/>
            <path fill="#fffbeb" d="m26 23 54 43 54-43q-1-4-7-4H33q-5 0-7 4Z"/>
            <path d="M80 80Q43 53 66 46q10-2 14 6 8-13 20-3 11 10-20 31" fill="#e37551" stroke="none"/>
          </g>
          <path d="m8 49 7 2m-5-21 5 5m128 44 9 3m-13 6 5 8" stroke="#e7ab42" stroke-width="4"/>
        </svg>
        <b>分享集章進度{icon('next')}</b>
        <span></span>
      </button>
  </section>"""


def detail_page(slug, image):
    ids = list(THEMES)
    index = ids.index(slug)
    city = key(slug)
    name, place, story = THEMES[slug]
    src = f"../../{image}"
    schedule = "../../" + (city + "/" if city else "")

    def neighbor(step):
        dest = ids[(index + step) % len(ids)]
        label = regions.NAMES[key(dest)]
        return (f'<a href="../{dest}/">{icon("prev")} {label}</a>' if step < 0 else
                f'<a href="../{dest}/">{label} {icon("next")}</a>')

    return f"""<article class="detail" style="--paint:#{trucks.THEMES[city].body}">
    <div class="photo">
      <a class="postcard" href="{src}" aria-label="放大{name}明信片">
        <img src="{src}" alt="{regions.NAMES[city]}的{name}與{place}插圖" width="1200" height="630">
        {icon("zoom")}
      </a>
      <nav class="neighbors" aria-label="翻閱明信片">
        {neighbor(-1)}<span>{index + 1:02} / {len(ids)}</span>{neighbor(1)}
      </nav>
    </div>
    <div class="story">
      <p class="eyebrow">{regions.NAMES[city]} ・ {place}</p>
      <h1>{name}</h1>
      <p>{story}</p>
      <div class="actions">
        <button class="primary" id="collect"><span>{icon("stamp")}蓋章收集</span><span>{icon("check")}已收集</span></button>
        <a download href="{src}">{icon("download")}存明信片</a>
      </div>
      <p id="result" role="status"></p>
      {bonus_notice()}
      <a href="{schedule}" class="lookup">查{regions.NAMES[city]}垃圾車時間 {icon("next")}</a>
    </div>
  </article>
  <div class="back"><a href="../#{slug}">{icon("book")}小車圖鑑 <b><span id="count">0</span> / {len(ids)}</b></a>
    <button id="achievements" aria-haspopup="dialog">我的成就{icon('next')}</button></div>
  <dialog id="zoom" aria-label="放大明信片">
    <form method="dialog"><button aria-label="關閉">{icon("close")}</button></form>
    <div><img src="{src}" alt="{name}明信片" width="1200" height="630"></div>
  </dialog>"""


def achievements(groups):
    rows = []
    for group, (name, goal, _, _) in BADGES.items():
        cities = " ".join(s for s, area in groups.items() if group == area or group in ("啟程", "環島"))
        rows.append(f"""<li class="badge" data-members="{cities}" data-goal="{1 if group == '啟程' else len(cities.split())}">
          {badge(group)}<span><b>{name}</b><small>{goal}</small></span><strong></strong></li>""")
    return f"""<dialog id="badges" aria-labelledby="badgeTitle">
    <form method="dialog"><h2 id="badgeTitle">我的成就</h2><button aria-label="關閉">{icon("close")}</button></form>
    <ul>{''.join(rows)}</ul>
    <button id="bonusBadge" aria-haspopup="dialog">
      <span class="seal">{icon('moon')}</span>
      <span><b>隱藏成就</b><small>集齊所有縣市解鎖</small></span>{icon('next')}
    </button>
    <button id="shareProgress" class="primary">{icon('share')}分享集章進度</button>
    <p>只分享收集數量，不會列出縣市。</p>
  </dialog>"""


def page(site, asset, groups, slug=""):
    up = "../../" if slug else "../"
    root = site + "trucks/"
    url = root + (slug + "/" if slug else "")
    image = "assets/postcards/" + (slug or "album") + ".png"
    promo = stickers.banner(asset, slug, up)
    if slug:
        name, _, story = THEMES[slug]
        title = f"{regions.NAMES[key(slug)]}・{name}｜{TITLE}"
        desc = story
        content = detail_page(slug, image) + "\n  " + promo + achievements(groups)
        brand = f'{icon("prev")}小車圖鑑'
    else:
        title = f"{TITLE}｜{len(THEMES)} 款縣市小車圖鑑與集章"
        desc = f"從台北小籠包號到馬祖的浪花號，收集 {len(THEMES)} 款垃圾車與在地風景，解鎖成就、分享專屬明信片。"
        content = album_page(groups, promo) + achievements(groups)
        brand = '<img src="../assets/icon.svg" alt="" width="32" height="32">小車圖鑑'
    return f"""<!DOCTYPE html>
<html lang="zh-Hant-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta name="theme-color" content="#f9f9f2">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:locale" content="zh_TW">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{site}{image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{title}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="{up}assets/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="{up}{asset('assets/album.css')}">
<link rel="stylesheet" href="{up}{asset('assets/stickers.css')}">
<script src="{up}{asset('assets/stickers.js')}" defer></script>
<script src="{up}{asset('assets/album.js')}" defer></script>
</head>
<body>
<div class="wrap">
  <nav class="bar" aria-label="網站導覽">
    <a href="{'../#' + slug if slug else './'}" class="brand">{brand}</a>
    <a href="{up}{key(slug) + '/' if key(slug) else ''}">查垃圾車時間</a>
    <button id="share" aria-haspopup="dialog">{icon("share")}分享{'小車' if slug else '圖鑑'}</button>
  </nav>
  <main data-city="{slug}" data-slugs="{' '.join(THEMES)}">
    {content}
    <p id="storageNote" role="status" hidden>瀏覽器無法儲存集章紀錄，離開這一頁後可能會遺失進度。</p>
    <noscript>開啟 JavaScript 即可收集小車、查看成就與分享連結。</noscript>
  </main>
  {reward()}
  <footer>
    <p>集章紀錄保存在這個瀏覽器。<a href="{up}privacy/">隱私權與清除紀錄</a></p>
    <a href="https://github.com/stwater20/tpe-trash-countdown#授權與署名" target="_blank" rel="noopener noreferrer">插圖授權 · Sheng-Shan Chen</a>
    <a href="https://sectools.tw/tools" target="_blank" rel="noopener noreferrer">更多 SecTools 生活工具</a>
  </footer>
</div>
<dialog id="shareSheet" aria-labelledby="shareTitle">
  <form method="dialog"><h2 id="shareTitle">分享明信片</h2><button aria-label="關閉">{icon("close")}</button></form>
  <img src="{up}{image}" alt="{title}" loading="lazy" width="1200" height="630">
  <textarea id="shareText" aria-label="分享文字與網址" readonly rows="3"></textarea>
  <div class="actions">
    <button id="native" class="primary" hidden>{icon("share")}分享</button>
    <button id="copy">{icon("copy")}複製連結</button>
    <a id="line" target="_blank" rel="noopener noreferrer">LINE</a>
  </div>
  <p id="message" role="status"></p>
  <a href="{up}{image}" download>{icon('download')}下載明信片</a>
</dialog>
</body>
</html>
"""


def build(root, site, asset):
    groups = {slug or "taipei": group for group, slugs in regions.GROUPS.items()
              for slug in slugs if regions.published(root, slug)}
    if set(THEMES) != set(groups):
        raise ValueError(f"Check album themes for {set(THEMES) ^ set(groups)}")
    urls = {}
    for slug in ("", *THEMES):
        folder = root / "trucks" / slug
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "index.html").write_text(page(site, asset, groups, slug), "utf-8")
        urls[site + "trucks/" + (slug + "/" if slug else "")] = "2026-12-28"
    return urls

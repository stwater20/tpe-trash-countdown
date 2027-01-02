"""台北市例行收運指南，與各區時刻表一起產生。"""
from html import escape
from urllib.parse import quote


def dep(key, title):
    return f'<a href="https://www.dep.gov.taipei/News_Content.aspx?n=ACEFA960B5A4ACD7&amp;s={key}">{title}</a>'


CALENDAR = f"""
<p class="lead">台北市垃圾車每週三、週日例行停收。選擇日期，查看當日的例行收運項目與下一個收運日。</p>
<p class="warn">月曆已列入 2027 年春節公告，其餘日期依例行週表推算。臨時調整請查<a href="https://www.dep.gov.taipei/">環保局最新公告</a>。</p>
<section id="month" class="guide-card" hidden>
  <div class="month-bar">
    <button id="prev" aria-label="上個月">‹</button><strong id="monthTitle"></strong>
    <button id="next" aria-label="下個月">›</button><button id="resetMonth">今天</button>
  </div>
  <div class="calendar" id="dates" role="group" aria-labelledby="monthTitle"></div>
  <p id="selection" role="status"></p>
</section>
<h2>停收日可以去哪裡倒垃圾？</h2>
<p>台北市各區另設限時收受點，可先查<a href="https://www.dep.gov.taipei/News.aspx?n=00CB5204D6AA86C0&amp;sms=1F1277311DE8F7A5">環保局的收受點與服務時段</a>，確認收受項目再出門。路邊行人清潔箱不能丟家戶垃圾。</p>
<h2>連假和凌晨班次怎麼看？</h2>
<p>春節加班時段請依市府公告，平日依例行週表。班表的 24:11 是隔天凌晨 00:11，收運項目仍依前一晚的班表。部分路線另有指定星期，請以各站時刻表為準。</p>
<p class="source">臺北市環保局提供的{dep("FBDF344F5A0E5F96", "連假收運說明")}與{dep("9B8DE0E3981808A1", "停收日替代方案")}。</p>
"""

RECYCLING = f"""
<p class="lead">台北市夜間回收車原則上週一、五收平面類，週二、四、六收立體類。週三、日例行停收。</p>
<p class="today" id="kindToday" role="status" hidden></p>
<div class="guide-card">
  <label for="item">查回收物的分類和收運日</label>
  <input type="search" id="item" placeholder="例如紙餐盒、塑膠袋、牛奶盒">
  <p id="answer" role="status"></p>
  <div id="materials">
    <div data-kind="平面" data-days="15"><h2>平面類 · 週一、五</h2><p>乾淨舊衣、舊書、報紙、雜誌、紙張、乾淨塑膠袋</p></div>
    <div data-kind="立體" data-days="246"><h2>立體類 · 週二、四、六</h2><p>紙餐盒、牛奶盒、果汁盒、鋁箔包、寶特瓶、玻璃瓶、鐵罐、鋁罐、乾淨保麗龍</p></div>
  </div>
</div>
<h2>紙餐盒和報紙要分開嗎？</h2>
<p>要。紙餐盒與牛奶盒都屬於紙容器，建議週二、四、六交給回收車。報紙與一般紙張則屬於平面類。</p>
<h2>錯過分類日怎麼辦？</h2>
<p>依環保局說明，無法配合分天回收時，可先分類好，再一起交給回收人員。有些站只有特定班次收回收物，出門前請確認週表中的「回收」一列。</p>
<p class="source">臺北市環保局提供的{dep("252B16B10D3CA3F9", "紙容器回收說明")}與{dep("8FD4DD93A294185E", "分天回收問答")}。</p>
"""

REMINDERS = """
<p class="lead">在清運點選好班次，就能把每週到站時間加進手機日曆。要保留提醒，即使關掉網站也能收到通知，請選手機日曆並確認通知權限。</p>
<div class="guide-card">
  <h2>先選好要提前幾分鐘</h2>
  <form id="reminder">
    <label for="lead">到站前</label>
    <select id="lead"><option>5</option><option selected>10</option><option>15</option><option>30</option></select> 分鐘
    <fieldset><legend>要提醒的項目</legend>
      <label><input type="checkbox" value="g" checked> 一般垃圾</label>
      <label><input type="checkbox" value="r" checked> 資源回收</label>
      <label><input type="checkbox" value="f" checked> 廚餘</label>
    </fieldset>
    <button type="submit" class="cta">儲存偏好，回首頁選清運點</button>
    <p id="feedback" role="status"></p>
  </form>
  <p class="lead">此步只在這個瀏覽器記住設定。選好清運點後，還需按下「加入日曆」並匯入，才會建立提醒。</p>
</div>
<h2>iPhone 或支援 .ics 的日曆</h2>
<p>選好站點和時段，展開「提醒設定」核對項目，再按「加入日曆（每週提醒）」。開啟下載的 .ics 檔，檢查收運日與通知時間，將行程加入日曆。若在 LINE 內無法下載，請改用手機瀏覽器開啟。</p>
<h2>Android 或 Google 日曆</h2>
<p>按「加到 Google 日曆」，確認每週重複的星期，手動設定通知提前時間並儲存。不同收運日可能分成多個按鈕，請逐一加入。</p>
<h2>只想今天提醒我</h2>
<p>按「開著本頁時提醒」並保留頁面。瀏覽器切到背景或手機休眠可能延誤提醒，用完請按「取消本頁提醒」。</p>
<h2>班次變更後會自動同步嗎？</h2>
<p>已匯入的行程不會跟著網站更新。遇到改點或換班，請先刪除日曆裡的舊重複行程，再匯入新班次。2027 年春節已公告停收、改為定點或未公布逐站時間的日期，新下載的日曆檔會排除。Google 日曆每週重複行程請自行調整。</p>
"""

PAGES = {
    "停收日曆": ("台北市垃圾車停收日曆", "按日期查詢台北市垃圾車例行停收日、回收分類和下次收運日，另提供假期公告與限時收受點資訊。", CALENDAR),
    "資源回收": ("台北市資源回收分類與時間", "查詢台北市平面與立體回收物的收運星期，輸入紙餐盒、塑膠袋等品項查下一個例行回收日。", RECYCLING),
    "垃圾車提醒": ("台北市垃圾車提醒設定", "設定垃圾、回收與廚餘的提前提醒時間，將每週清運班次加到 iPhone、Android 或 Google 日曆。", REMINDERS),
}


def build_guides(root, site, page, updated, asset):
    urls = []
    for name, (title, desc, content) in PAGES.items():
        url = site + quote(name) + "/"
        urls.append(url)
        links = "".join(f'<a href="../{quote(path)}/">{path}</a>' for path in ["今天有垃圾車嗎", *PAGES] if path != name)
        body = f"""<p class="crumb"><a href="../">台北市</a> › {name}</p>
<h1>{title}</h1>
{content}
<a class="cta" href="../?map=1">在地圖上找清運點</a>
<nav class="guide-links" aria-label="收運指南">{links}<a href="../">查下一班倒數</a></nav>
<p class="source">台北市表定班次資料更新日為 {escape(updated)}。</p>"""
        ld = {"@context": "https://schema.org", "@type": "WebPage", "url": url, "name": title,
              "description": desc, "inLanguage": "zh-Hant-TW"}
        html = page(title + "｜台北倒垃圾", desc, url, 1, body, ld)
        assets = f"""<link rel="stylesheet" href="../{asset('assets/guides.css')}">
<script src="../{asset('assets/guides.js')}" defer></script>"""
        out = root / name / "index.html"
        out.parent.mkdir(exist_ok=True)
        out.write_text(html.replace("</head>", assets + "\n</head>"), "utf-8")
    return urls

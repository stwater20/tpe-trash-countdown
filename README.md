# 🚛 台北市垃圾車時間查詢｜垃圾車幾點到？即時倒數＋日曆提醒

選你家附近的清運點，即時倒數垃圾車抵達時間，一鍵把每週收運時間加進手機日曆。純靜態網站，跑在 GitHub Pages 上，GitHub Actions 每週檢查市府班次資料。

姊妹站：[新北市垃圾車時間查詢](https://ntpc-trash-countdown.sectools.tw/)（[repo](https://github.com/stwater20/ntpc-trash-countdown)）

## ✨ 功能

- **下一班倒數**：以台北時間計算下一次收運（垃圾／回收／廚餘分開計）。一小時內顯示分秒倒數，10 分鐘內醒目提示。表定停靠期間改為倒數離站，離站後切換至下一班。只有缺少離站資料的舊快取或班次保留 15 分鐘寬限
- **比較附近班次**：結果直接顯示下一班是今天、明天或其他日期，可按下次表定收運時間排序
- **今天可以丟什麼**：依收運日列出一般垃圾、廚餘、回收類別（平面類／立體類）
- **找清運點**　區→里瀏覽、關鍵字搜尋（不選行政區時直接搜全台北市）、📍 GPS 定位找全市最近 20 個地點（含距離）
- **[互動地圖](https://tpe-trash-countdown.sectools.tw/?map=1)**　地圖跟隨搜尋結果。拖曳到目標區域，按「搜尋這一帶」即可按距離排列附近 20 個地址，不需定位。站牌代表表定收運點，並無車輛 GPS 資料。
- **新北快查**　按「查新北市」才載入姊妹站行政區清單，選區後可搜尋路名和里名。點選班次會直接開啟新北站對應的倒數與日曆。
- **聰明搜尋**：國字數字、全形半形、臺／台自動統一（「中山北路二段」也找得到「中山北路2段」），可用空白分隔多個關鍵字，也能搜里名、路線
- **同地點多班合併**：同一地址有多個時段時合併成一筆，詳情頁可切換班次
- **每週時刻表**：台北市週三、週日停收；回收週一、五收平面類，週二、四、六收立體類
- **📅 加入日曆**：產生 .ics 檔（每週重複事件），可設定提前 5／10／15／30 分鐘提醒、要提醒哪些項目；另有 **📆 加到 Google 日曆**一鍵連結
- **App 內建瀏覽器提示**：在 LINE／FB／IG 內開啟時提示改用手機瀏覽器（LINE 自動帶 `openExternalBrowser=1`），避免日曆檔下載失敗
- **⭐ 我的清運點**：收藏多個清運點並可命名（家、公司），放在頁面最上方，卡片直接顯示下一班時間與倒數
- **🔔 開著本頁時提醒**：頁面開著（含背景分頁）時，到達前依設定分鐘數跳通知、震動與提示音；分頁標題也會顯示倒數
- **🧭 導航**：一鍵開 Google 地圖步行路線到清運點
- **📴 離線提示**：斷線時提示正在顯示上次載入的資料
- **🚛 插畫與溫柔的話**：會動的垃圾車插畫（尊重「減少動態效果」設定）、依時段問候，倒數下方依狀態給一句打氣
- **🌏 多語系**：`/en/`、`/vi/`、`/id/` 英文、越南文、印尼文介面（給外籍看護、移工與外國朋友）；清運點地址依官方資料維持中文，行政區附羅馬拼音
- **今天有垃圾車嗎**：`/今天有垃圾車嗎/` 依台北時間自動顯示今天、明天的收運狀態與一週收運表，完全由資料與固定規則產生
- **🗑️ 行人專用清潔箱**：`/行人清潔箱/` 列出臺北市環保局公開的路邊清潔箱與景點商圈場域自設清潔箱，可依行政區／路名篩選、定位找最近的並導航；頁面清楚提醒只能丟隨手小垃圾。資料由 `scripts/fetch-bins.mjs` 在獨立的排程（`.github/workflows/update-bins.yml`）每月自動同步，和垃圾車資料互不影響
- **🔗 可分享網址**：選好的清運點會寫進網址 hash，貼給家人直接開
- **記住上次選擇**：下次打開直接顯示你的清運點
- **生活指南**　停收日曆可選日期，回收分類可輸入品項，提醒設定可先儲存偏好再回首頁選站。
- **道路時間表**　跨 3 里以上且至少有 12 個不同地址的道路會產生專頁，例如 [大安區復興南路](https://tpe-trash-countdown.sectools.tw/大安區/復興南路/)。行政區、里別和路名頁都支援查門牌、查看表定停靠區間和開啟地圖。
- **各區／各里時間表頁**：12 區、450+ 里各有一頁靜態清運時間表（如 `/大安區/民輝里/`），搜尋「XX里垃圾車時間」可直接找到，點清運點即開啟倒數與日曆；每頁標明資料來源與更新日期；頁面會顯示今天有沒有收、標示今天的下一班，並可篩選路名或里名
- **📲 加到主畫面**：PWA，可安裝成 App、離線也能看上次載入的資料

## 🏗️ 架構

```
index.html              ← 首頁、搜尋、定位、收藏與日曆
data/index.json         ← 行政區索引（Actions 產生）
data/<行政區>.json       ← 各區清運點資料（Actions 產生）
scripts/fetch-data.mjs  ← 抓資料腳本（Node 20+，無外部套件）
scripts/fetch-bins.mjs  ← 抓行人專用清潔箱資料，輸出 data/bins.json（座標手誤會自動修正）
scripts/build-pages.py  ← 產生 <區>/<里>/、今天有垃圾車嗎、en/vi/id 語系頁與 sitemap.xml（Python 3 標準函式庫）
scripts/guides.py       ← 產生停收日曆、資源回收、垃圾車提醒
assets/guides.js        ← 台北時間月曆、回收品名查詢、提醒偏好
assets/map.js           ← 地圖、標記分群與附近查詢
assets/ntpc.js          ← 新北姊妹站跨站查詢
scripts/i18n.json       ← 英文、越南文、印尼文翻譯（缺任何一句翻譯時建置會失敗）
assets/page.js          ← 靜態頁的今日狀態、下一班標示與篩選
<行政區>/…/index.html    ← 產生的靜態時間表頁（勿手改）
manifest.webmanifest, sw.js, assets/ ← PWA、圖示、社群分享預覽圖
.github/workflows/update-data.yml ← 台灣時間每週一 04:17 排程檢查
```

前端不直接呼叫 data.taipei API，改由 GitHub Actions 在伺服器端抓資料、切成每區 JSON commit 進 repo，網站讀同源檔案：快、穩、離線可快取，也不怕 API 掛掉。

資料更新後執行 `python3 scripts/build-pages.py` 重建頁面。排程只在班次變動時提交並要求 GitHub Pages 重新建置。CI 會檢查產生頁面與資料是否同步。

修改地圖、新北快查、時刻表或指南的 JS 與 CSS 後，也請執行同一指令。它會依檔案內容更新資源網址的版本，讓首頁、語系頁、靜態頁及離線快取取得一致的檔案。

## 🚀 部署

1. Fork 或推這個 repo 到 GitHub
2. Actions 頁籤 → 「Update garbage truck data」→ Run workflow（第一次手動跑，之後每週自動）
3. Settings → Pages → Deploy from a branch → main / root
4. 完成，網址在 `https://<帳號>.github.io/<repo名>/`

## 📅 資料來源與授權

- 資料：[臺北市資料大平臺「臺北市垃圾車點位路線資訊」](https://data.taipei/dataset/detail?id=6bb3304b-4f46-4bb0-8cd1-60c66dcd1cae)（臺北市政府環境保護局，公開授權）
- 12 個行政區，約 4,000 筆班次，同地點可能有多班。每筆包含地址、里、到站時間、經度、緯度、垃圾／回收／廚餘三組週表、路線車次及離站時間。時間均採台北時區。明確的收運日與品項註記優先，語意不明的星期備註保留原文與預設週表並在匯入時提示。
- ⚠️ 表定時間僅供參考，實際以現場為準；颱風等天災停收請看環保局公告

由 [sectools.tw](https://sectools.tw/) 製作的生活小工具。

## License

程式碼使用 MIT 授權。資料依臺北市資料大平臺授權條款。內附 [Leaflet 1.9.4](assets/vendor/leaflet/LICENSE) 使用 BSD-2-Clause。底圖由 [OpenStreetMap 貢獻者](https://www.openstreetmap.org/copyright) 提供，請遵守[圖磚使用政策](https://operations.osmfoundation.org/policies/tiles/)。開啟地圖才會向圖磚服務請求可見範圍，Service Worker 僅快取同站資源。

## 品質驗證

每次 push / pull request 會執行瀏覽器回歸測試。使用 Node.js 22：

```sh
npm install --no-save playwright@1.58.2
npx playwright install chromium
node --test tests/fetch-data.test.mjs
node tests/smoke.cjs
node tests/journeys.cjs
node tests/map.cjs
node tests/ntpc.cjs
node tests/offline.cjs
```

測試以手機尺寸與非台灣時區，驗證查詢、語系頁、今天有垃圾車嗎頁、全市搜尋、本頁提醒、分頁標題、離線提示、靜態頁今日狀態與篩選、跨區定位、同地點多班合併、寬限時間、搜尋正規化、收藏倒數與命名、提醒設定、Google 日曆連結、LINE 內建瀏覽器提示、損壞收藏資料復原、收藏、倒數更新時鍵盤焦點、日曆下載、清空行政區、網路錯誤重試及搜尋。預設攔截請求讀取本機檔案，不需啟動伺服器；也可設定 `TEST_URL` 測試部署站。

倒數為固定 Asia/Taipei 的表定排程，並非車輛即時到站預測。收藏與偏好僅存於使用者瀏覽器，儲存不可用時仍可查詢。資料抓取有逾時與完整性檢查，來源異常時保留既有資料。

官方的 `24:xx` 表示該收運日隔天凌晨。倒數與日曆使用實際抵達日期和時間，回收分類則按前一晚的收運日。表定時間更新後，舊收藏與連結若能唯一對應到相同地點與車次，會自動使用新時刻。

### 定位限制

定位僅在安全連線且瀏覽器／所在頁面允許的情況下可用。內嵌頁面若被 Permissions Policy 禁止定位，前端無法解除限制；網站會顯示中文說明，提供獨立開啟正式網站及手動查詢入口。未授權、位置不可用和逾時也有個別中文提示，不會直接顯示瀏覽器英文錯誤。測試包含真正的 `Permissions-Policy: geolocation=()` 回應、三種錯誤與成功定位。

2026-12-15 已驗證台北與新北正式站的 Cloudflare 回應標頭為 `Permissions-Policy: geolocation=(self), camera=(), microphone=()`。此規則只匹配兩個完整主機名稱，順序在全站安全標頭規則之後。瀏覽器仍須取得使用者同意才能定位，拒絕時可直接在地圖選位置或輸入路名。定位距離在瀏覽器內計算，地圖服務會收到瀏覽區域的圖磚請求。

若日後定位失效，先確認兩個站的回應標頭，再檢查瀏覽器與作業系統的位置權限。

```sh
curl -fsSI https://tpe-trash-countdown.sectools.tw/ | grep -i permissions-policy
curl -fsSI https://ntpc-trash-countdown.sectools.tw/ | grep -i permissions-policy
```

// 離線可用：頁面與資料走網路優先（拿得到就用最新），斷線時改用快取
const CACHE = "tpe-trash-v3";
const SHELL = ["./", "index.html", "privacy/", "data/index.json", "manifest.webmanifest", "assets/icon.svg", "assets/icon-192.png",
  "assets/stickers.css?v=0ddda5bcb9fa", "assets/stickers.js?v=00b3a20c32b0",
  "assets/spring.js?v=e9bed69fcaf5", "assets/spring.css?v=32105b9be7c8",
  "assets/address.js?v=b2070d8bf181",
  "assets/app.js?v=93d2e7daec78", "assets/app.css?v=43a14fd5b239", "assets/ntpc.js?v=ac4e174fb8e4", "assets/ntpc.css?v=83c2dd46798b"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => /^tpe-trash-v\d+$/.test(k) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function offlineResponse(request) {
  const isPage = request.mode === "navigate";
  const cached = await caches.open(CACHE).then(async cache => {
    return await cache.match(request) || (isPage && await cache.match(request, { ignoreSearch: true }));
  }).catch(() => undefined);
  if (cached) return cached;
  if (!isPage) return Response.error();

  // 避免把首頁 HTML 塞進未快取的深層網址，導致相對路徑指到錯誤位置。
  return new Response(`<!doctype html><html lang="zh-Hant-TW"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>目前離線｜台北倒垃圾</title>
    <main><h1>目前離線</h1><p>這一頁還未儲存。連線後可重新開啟，或回首頁查看上次載入的資料。</p>
    <a href="${self.registration.scope}">回台北倒垃圾首頁</a></main></html>`, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8" }
  });
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || !req.url.startsWith(self.registration.scope)) return;
  // 僅快取本站公開資源，略過 CDN 注入的驗證、分析等端點。
  const path = req.url.slice(self.registration.scope.length).split("?")[0];
  if (path.startsWith("cdn-cgi/") || path.startsWith("api/") || path.endsWith(".status.json")) return;
  if (req.mode !== "navigate" && !/^(assets\/|data\/|manifest\.webmanifest$)/.test(path)) return;
  const key = req.mode === "navigate" ? req.url.split("?")[0] : req;

  const network = fetch(req);
  // 等快取寫完才讓 service worker 結束，但仍可立即回應頁面。
  e.waitUntil(network.then(response => {
    if (!response.ok) return;
    const copy = response.clone();
    return caches.open(CACHE).then(cache => cache.put(key, copy));
  }).catch(() => {}));
  e.respondWith(network.catch(() => offlineResponse(req)));
});

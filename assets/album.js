(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const { city, slugs } = document.querySelector("main").dataset;
  const cities = slugs.split(" ");
  const prefix = "tpe-trash-stamp/";
  const stamps = new Set();
  const temporary = new Set();
  const cards = Array.from(document.querySelectorAll(".card"));
  const badges = Array.from(document.querySelectorAll(".badge"));
  const filters = Array.from(document.querySelectorAll("[data-filter]"));
  const albumPath = city ? "../" : "./";
  const assets = albumPath + "../assets/";
  const reward = $("reward");
  const sheet = $("shareSheet");
  const bonusFile = $("saveBonus");
  const bonusArt = $("rewardArt");
  let loadingBonus = false;
  let sharingBonus = false;
  let filter = "all";

  function applyFilter() {
    let shown = 0;
    for (const button of filters) button.setAttribute("aria-pressed", String(button.dataset.filter === filter));
    for (const card of cards) {
      card.hidden = !(filter === "all" || filter === card.dataset.area ||
        (filter === "missing" && !stamps.has(card.dataset.city)));
      if (!card.hidden) shown++;
    }
    $("matches").textContent = "顯示 " + shown + " 台小車";
    $("bonusCard").hidden = filter !== "all";
    $("sendCard").hidden = filter !== "all";
    $("sendCard").querySelector("span").textContent = "已收集 " + stamps.size + " / " + cities.length + " 台";
    $("complete").hidden = shown !== 0;
  }

  // Use the same local file for preview and download. This keeps saving a
  // postcard inside the modal from being mistaken for a page navigation.
  async function loadBonus() {
    if (loadingBonus || bonusArt.hasAttribute("src")) return;
    loadingBonus = true;
    const path = assets + "postcards/sectools.png";
    let src = path;
    try {
      const res = await fetch(path);
      if (res.ok && res.headers.get("content-type")?.startsWith("image/png")) {
        const blob = await res.blob();
        if (stamps.size === cities.length) src = URL.createObjectURL(blob);
      }
    } catch { /* Keep the direct PNG link for browsers without local file support. */ }
    loadingBonus = false;
    if (stamps.size !== cities.length) return;
    bonusArt.src = bonusFile.href = src;
    bonusArt.hidden = $("shareBonus").disabled = false;
    $("artStatus").hidden = true;
  }

  // The bonus is derived from the same 19 stamps, never a separate city or stored flag.
  function refreshBonus() {
    const missing = cities.filter(slug => !stamps.has(slug));
    const unlocked = !missing.length;
    const badge = $("bonusBadge");
    badge.classList.toggle("earned", unlocked);
    badge.querySelector("b").textContent = unlocked ? "夜巡夥伴" : "隱藏成就";
    badge.querySelector("small").textContent = unlocked ? "已達成，查看隱藏款" : "集齊所有縣市解鎖";
    $("bonusNotice").hidden = !unlocked;
    const card = $("bonusCard");
    if (card) {
      $("hint").hidden = unlocked;
      card.querySelector("b").textContent = unlocked ? "夜巡號" : "隱藏款";
      card.querySelector("small").textContent = unlocked ? "SecTools.tw" : "還差 " + missing.length + " 台解鎖";
      card.querySelector(".mystery").toggleAttribute("hidden", unlocked);
      const truck = card.querySelector("img");
      truck.hidden = !unlocked;
      if (unlocked && !truck.hasAttribute("src")) truck.src = assets + "sectools-truck.svg";
    }
    $("rewardHint").hidden = unlocked;
    $("rewardPrize").hidden = !unlocked;
    $("rewardTitle").textContent = unlocked ? "隱藏款已解鎖" : "神祕的第 " + (cities.length + 1) + " 台";
    if (!unlocked) {
      $("findNext").href = albumPath + missing[0] + "/";
      $("findNext").querySelector("span").textContent = "還差 " + missing.length + " 台，繼續集章";
      if (bonusArt.src.startsWith("blob:")) URL.revokeObjectURL(bonusArt.src);
      bonusArt.removeAttribute("src");
      bonusFile.removeAttribute("href");
      bonusArt.hidden = $("shareBonus").disabled = true;
      $("artStatus").hidden = false;
      if (sharingBonus && sheet.open) sheet.close();
    } else if (reward.open) loadBonus();
  }

  function openReward() {
    $("badges").close();
    if (!reward.open) reward.showModal();
    refreshBonus();
  }

  function refresh() {
    stamps.clear();
    try {
      for (const slug of cities) {
        if (localStorage.getItem(prefix + slug) === "1") stamps.add(slug);
      }
    } catch {
      $("storageNote").hidden = false;
    }
    temporary.forEach(slug => stamps.add(slug));
    $("count").textContent = stamps.size;
    refreshBonus();
    for (const badge of badges) {
      const n = badge.dataset.members.split(" ").filter(slug => stamps.has(slug)).length;
      const goal = Number(badge.dataset.goal);
      const earned = n >= goal;
      badge.classList.toggle("earned", earned);
      badge.querySelector("strong").textContent = earned ? "已達成" : n + " / " + goal;
      const medal = badge.querySelector(".seal");
      document.querySelector('.seals [data-medal="' + medal.dataset.medal + '"]')?.classList.toggle("earned", earned);
    }
    if (city) {
      $("collect").disabled = stamps.has(city);
      if (!stamps.has(city)) $("result").textContent = "";
      return;
    }
    document.querySelector("progress").value = stamps.size;
    for (const card of cards) card.classList.toggle("is-collected", stamps.has(card.dataset.city));
    applyFilter();
  }

  if (city) {
    $("collect").addEventListener("click", () => {
      const before = badges.filter(b => b.classList.contains("earned"));
      try {
        localStorage.setItem(prefix + city, "1");
      } catch {
        temporary.add(city);
        $("storageNote").hidden = false;
      }
      refresh();
      const earned = badges.filter(b => !before.includes(b) && b.classList.contains("earned"));
      $("result").textContent = earned.length
        ? "解鎖成就「" + earned.map(b => b.querySelector("b").textContent).join("」、「") + "」！"
        : "蓋好章了！還差 " + (cities.length - stamps.size) + " 台就集滿。";
      if (stamps.size === cities.length) {
        $("bonusNotice").focus({ preventScroll: true });
        $("bonusNotice").scrollIntoView({ block: "nearest" });
      }
    });
    document.querySelector(".postcard").addEventListener("click", event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      $("zoom").showModal();
      const box = $("zoom").querySelector("div");
      box.scrollLeft = box.scrollWidth - box.clientWidth;
    });
  } else {
    document.querySelector(".filters").hidden = false;
    // Preserve the selected region when returning from a postcard with Back.
    if (filters.some(b => b.dataset.filter === history.state?.area)) filter = history.state.area;
    function select(area) {
      filter = area;
      applyFilter();
      history.replaceState({ area }, "");
    }
    for (const button of filters) button.addEventListener("click", () => select(button.dataset.filter));
    $("showAll").addEventListener("click", () => {
      select("all");
      filters[0].focus();
    });
  }
  refresh();
  window.addEventListener("pageshow", refresh);
  window.addEventListener("storage", event => {
    if (!event.key || event.key.startsWith(prefix)) refresh();
  });

  $("achievements").addEventListener("click", () => $("badges").showModal());
  $("bonusCard")?.addEventListener("click", openReward);
  $("bonusBadge").addEventListener("click", openReward);
  $("bonusNotice").addEventListener("click", openReward);
  if (!city) {
    if (location.hash === "#bonus") openReward();
    window.addEventListener("hashchange", () => {
      if (location.hash === "#bonus") openReward();
      else reward.close();
    });
    reward.addEventListener("close", () => {
      if (location.hash === "#bonus") history.replaceState(history.state, "", location.pathname + location.search);
    });
  }
  for (const dialog of document.querySelectorAll("dialog")) {
    dialog.addEventListener("click", event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
  }

  // Always share public, canonical URLs. A progress message contains totals only.
  const canonical = document.querySelector('link[rel="canonical"]').href;
  const preview = sheet.querySelector("img");
  const download = sheet.querySelector("a[download]");
  let payload, copyValue;

  // Render a private progress slip locally. Only the number of stamps is used.
  async function progressCard(count, request) {
    const cover = new Image();
    cover.src = preview.src;
    await cover.decode();
    if (!sheet.open || payload !== request) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 820;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(cover, 0, 0, 1200, 630);
    ctx.fillStyle = "#1f5947";
    ctx.fillRect(0, 630, 1200, 190);
    ctx.fillStyle = "#fff9e9";
    ctx.font = "bold 46px sans-serif";
    ctx.fillText(count === cities.length ? "環島成功！全套小車到齊" : "我的小車集章冊", 58, 707);
    ctx.textAlign = "right";
    ctx.fillStyle = "#ffdf82";
    ctx.font = "bold 55px sans-serif";
    ctx.fillText(count + " / " + cities.length, 1145, 708);
    const step = 1096 / cities.length;
    for (let i = 0; i < cities.length; i++) {
      ctx.fillStyle = i < count ? "#ffdf82" : "#548070";
      ctx.beginPath();
      ctx.roundRect(55 + step * i, 744, step - 7, 30, 8);
      ctx.fill();
    }
    const png = canvas.toDataURL();
    if (!png.startsWith("data:image/png")) return;
    preview.src = download.href = png;
    preview.alt = request.text;
    preview.height = canvas.height;
    download.download = "taiwan-trucks-" + count + ".png";
    download.lastChild.textContent = "下載進度卡";
  }

  function openShare(mode) {
    const progress = mode === "progress";
    sharingBonus = mode === "bonus";
    $("badges").close();
    reward.close();
    const albumUrl = new URL(albumPath, canonical).href;
    const url = sharingBonus ? albumUrl + "#bonus" : progress ? albumUrl : canonical;
    const title = sharingBonus ? "SecTools.tw 夜巡號" : document.title.split("｜")[0];
    const text = sharingBonus ? "我解鎖了 SecTools.tw 的隱藏款小車！你也來挑戰環島集章吧。"
      : progress ? "跟著垃圾車逛台灣，我已收集 " + stamps.size + " / " + cities.length + " 台小車！"
      : city ? title + "，跟著垃圾車逛台灣！" : "跟著垃圾車逛台灣，一起集章、收藏小車明信片！";
    payload = { title: progress ? "我的集章進度" : title, text, url };
    const image = sharingBonus ? bonusFile.href : assets + "postcards/" + (progress || !city ? "album" : city) + ".png";
    preview.src = image;
    preview.height = 630;
    preview.alt = progress ? "跟著垃圾車逛台灣" : title;
    download.href = image;
    download.download = sharingBonus ? bonusFile.download : "";
    download.lastChild.textContent = "下載明信片";
    $("shareTitle").textContent = sharingBonus ? "分享隱藏款挑戰" : progress ? "分享集章進度" : city ? "分享小車" : "分享圖鑑";
    $("message").textContent = "";
    $("shareText").value = text + "\n" + url;
    copyValue = progress ? $("shareText").value : url;
    $("copy").lastChild.textContent = progress ? "複製進度" : "複製連結";
    $("line").href = "https://social-plugins.line.me/lineit/share?" + new URLSearchParams({ url, text });
    $("native").hidden = typeof navigator.share !== "function";
    sheet.showModal();
    // If the image or canvas is unavailable, keep the original postcard and text.
    if (progress) progressCard(stamps.size, payload).catch(() => {});
    const field = $("shareText");
    field.style.height = "auto";
    field.style.height = (field.scrollHeight + 2) + "px";
  }
  $("share").addEventListener("click", () => openShare("page"));
  $("shareProgress").addEventListener("click", () => openShare("progress"));
  $("sendCard")?.addEventListener("click", () => openShare("progress"));
  $("shareBonus").addEventListener("click", () => {
    if (stamps.size === cities.length) openShare("bonus");
  });
  $("copy").addEventListener("click", async () => {
    const field = $("shareText");
    try {
      await navigator.clipboard.writeText(copyValue);
      $("message").textContent = "已複製到剪貼簿";
    } catch {
      field.focus();
      field.setSelectionRange(field.value.length - copyValue.length, field.value.length);
      $("message").textContent = "請手動複製選取的內容";
    }
  });
  $("native").addEventListener("click", async () => {
    try {
      await navigator.share(payload);
    } catch (error) {
      if (error.name !== "AbortError") $("message").textContent = "無法開啟分享選單，請改用複製。";
    }
  });
})();

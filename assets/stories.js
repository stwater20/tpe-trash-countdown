// Hash links are public story names only. No search or location state travels with a share.
(() => {
  const scenes = [...document.querySelectorAll(".scene")];
  const tabs = document.querySelectorAll(".tabs a");
  function select() {
    const current = scenes.find(el => el.id === location.hash.slice(1)) || scenes[0];
    for (const el of scenes) el.hidden = el !== current;
    for (const tab of tabs) {
      if (tab.hash === "#" + current.id) tab.setAttribute("aria-current", "true");
      else tab.removeAttribute("aria-current");
    }
  }
  select();
  addEventListener("hashchange", select);
  for (const scene of scenes) {
    const play = scene.querySelector(".play");
    const samples = scene.querySelectorAll(".sample");
    const notice = scene.querySelector(".notice");
    play.hidden = false;
    play.onclick = () => {
      for (const button of samples) button.click();
      play.querySelector("span").textContent = "重播";
    };
    for (const button of samples) {
      const image = button.querySelector("img");
      const poster = image.src;
      image.onerror = () => {
        if (image.src === poster) return;
        image.src = poster;
        notice.textContent = "動畫載入失敗，請再試一次。";
      };
      button.disabled = false;
      button.onclick = () => {
        notice.textContent = "";
        image.src = image.dataset.motion;
      };
    }
  }
})();

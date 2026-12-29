// Older public links used /stickers/#drinks and /stickers/#home.
// Resolve only known episode links, never pass on the original query string.
(() => {
  const scene = document.querySelector(".scene");
  function restoreLink() {
    if (scene.id !== "family") return;
    const id = location.hash.slice(1);
    const link = [...document.querySelectorAll("[data-story]")].find(a => a.dataset.story === id);
    if (link && id !== scene.id) location.replace(link.href);
  }
  restoreLink();
  addEventListener("hashchange", restoreLink);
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
})();

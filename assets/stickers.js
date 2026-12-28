// Fetch the two short, finite animations only on an explicit preview request.
(() => {
  const promo = document.querySelector(".sticker-promo");
  if (!promo) return;
  const play = promo.querySelector(".sticker-play");
  const samples = promo.querySelectorAll("img[data-motion]");
  for (const img of samples) {
    const poster = img.src;
    img.addEventListener("error", () => {
      if (img.src === poster) return;
      img.src = poster;
      play.hidden = true;
    });
  }
  play.hidden = false;
  play.onclick = () => {
    for (const img of samples) img.src = img.dataset.motion;
  };
})();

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


def banner(asset, slug="", up=""):
    def preview(name):
        path = f"assets/stickers/{name}"
        return (f'<img src="{up}{asset(path + ".webp")}" data-motion="{up}{asset(path + "-motion.webp")}" '
                f'alt="{SAMPLES[name]}" width="192" height="162" loading="lazy" decoding="async">')

    local = slug if slug in SAMPLES else "taipei"
    return f"""<div class="sticker-promo" id="stickers" data-nosnippet>
    <div class="sticker-art" lang="zh-Hant">
      {preview(local)}
      {preview("wait")}
    </div>
    <div class="sticker-copy">
      <strong data-i18n>跟著垃圾車逛台灣</strong>
      <span data-i18n>24 張 LINE 動態貼圖・碳吉的家</span>
    </div>
    <div class="sticker-actions">
      <button type="button" class="sticker-play" hidden>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M4 2a1 1 0 0 1 1.5-.8l9 6a1 1 0 0 1 0 1.6l-9 6A1 1 0 0 1 4 14z"/></svg>
        <span data-i18n>試播</span>
      </button>
      <a href="{STORE}" target="_blank" rel="noopener noreferrer" data-i18n>到 LINE STORE 看全套</a>
    </div>
  </div>"""

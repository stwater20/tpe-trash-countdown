"""Regenerate the album's downloadable postcards with local fonts and Playwright.

With Node's Playwright installed, run `python3 scripts/truck_postcards.py`.
Pass optional slugs to update only specific cards, e.g. `taipei album`.
Set CHROME_PATH to use a local Chrome binary instead of Playwright's Chromium.
"""
from html import escape
from base64 import b64encode
import json
from pathlib import Path
import subprocess
import sys

sys.dont_write_bytecode = True
from album import THEMES
from regions import NAMES
import trucks
import stickers

ROOT = Path(__file__).resolve().parent.parent


def postmark(number, cover=False):
    waves = "M-204-12q16-10 32 0t32 0 32 0 32 0M-204 0q16-10 32 0t32 0 32 0 32 0M-204 12q16-10 32 0t32 0 32 0 32 0"
    return f"""<g transform="translate(1065 125) rotate(12)" fill="#be543c" text-anchor="middle">
      <g fill="none" stroke="#be543c" stroke-width="3">
        <circle r="70"/><circle r="63" stroke-width="1.8"/>
        <path d="M-54-22H54M-54 22H54{'' if cover else waves}"/>
      </g>
      <text y="-32" font-size="15" letter-spacing="2">TAIWAN</text>
      <text y="11" font-size="32">{number}</text>
      <text y="46" font-size="17" letter-spacing="3">POST</text>
    </g>"""


def car(slug, x, scale):
    """Place a truck on the road by aligning its wheels with the pavement."""
    return f"""<g transform="translate({x} 513) scale({scale}) translate(-72 -132)">
      <ellipse cx="141" cy="131" rx="71" ry="3.5" fill="#20443f" opacity=".17"/>
      {trucks.vehicle(slug)}
    </g>"""


def road(coast):
    if coast:
        waves = "t50 0" * 23
        verge = f"""<path d="M0 447q25-15 50 0{waves}V474H0Z" fill="#acdcdc"/>
          <path stroke="#fdfbf1" stroke-width="5" d="M21 460h30m9 5h8m199-6h23m13-2h10m25-2h41m8 7h14m694-1h35m15 0h14"/>"""
    else:
        verge = """<path fill="#bed5a6" d="M0 474V425q26-30 51 4q38-27 59 10q13-14 32 2Q294 415 451 460T971 430Q1135 364 1200 425V474"/>
          <path fill="#86ab84" d="M1110 474v-36a23 23 0 0 1 46 0v36M1140 474v-85a36 36 0 0 1 72 0v85"/>
          <path stroke="#54755c" stroke-width="7" d="M1175 474V419m-13 12 13 13 13-17M1131 474v-24"/>
          <path fill="none" stroke="#7a9f78" stroke-width="6" d="M65 455l-5-8m16 8 3-10m114 17 2-7m202-2-5-9m17 9 5-9"/>"""
    return f"""<path fill="#dce8d6" d="M0 474V383q94 7 178 57Q305 477 494 375T963 365Q1094 385 1200 304V474Z"/>
      {verge}
      <path fill="#c0d4c8" d="M0 474H1200V553H0Z"/>
      <path stroke="white" stroke-width="6" stroke-dasharray="40 38" d="M-5 535H1200"/>"""


def frame(content):
    return f"""<!DOCTYPE html><html lang="zh-Hant-TW"><meta charset="utf-8"><body style="margin:0">
    <svg viewBox="0 0 1200 630" width="1200" height="630" stroke-linecap="round" stroke-linejoin="round"
         fill="#203f36" font-family="Arial, PingFang TC, Noto Sans CJK TC, sans-serif" font-weight="700">
      <defs>
        <pattern id="airmail" width="96" height="12" patternUnits="userSpaceOnUse" patternTransform="skewX(-35)">
          <rect width="26" height="12" fill="#3d826e"/><rect x="48" width="26" height="12" fill="#d97252"/>
        </pattern>
      </defs>
      <rect width="1200" height="630" fill="#fff9ea"/>
      <path fill="url(#airmail)" d="M0 0H1200V12H0ZM0 618H1200V630H0Z"/>
      {content}
      <text x="600" y="597" text-anchor="middle" font-size="30" fill="#416558" letter-spacing="1.5">tpe-trash-countdown.sectools.tw/trucks/</text>
    </svg></body></html>"""


def postcard(key):
    name, place, _ = THEMES[key]
    slug = "" if key == "taipei" else key
    theme = trucks.THEMES[slug]
    size = min(96, 368 // len(name))
    number = list(THEMES).index(key) + 1
    # Leave room for the full width of the landmark beside the truck.
    scale = 2.38 if key in ("taipei", "chiayi-city", "lienchiang") else 1.96
    return frame(f"""
      <g style="{trucks.colors(theme)}">
        <circle cx="558" cy="184" r="66" fill="#ffda7a"/>
        <path fill="#e1edeb" d="M392 208q-1-33 38-33a53 53 0 0 1 101 0q39-1 39 33Z"/>
        <path fill="var(--light)" opacity=".74" d="M1082 301q0-26 27-27a38 38 0 0 1 71 0q22 0 25 27Z"/>
        {road(theme.landscape in ("port", "coast"))}
        {trucks.landmark(slug, 448, 474 - 88 * scale, scale)}
        {car(slug, 694, 2.94)}
        <path fill="#{theme.body}" d="M707 147v34a11 9 0 1 0 7 8V160l19 7v-11Z"/>
        <path fill="#{theme.cab}" d="M956 204v31a11 9 0 1 0 7 8V218l23-6v14a11 9 0 1 0 7 8V195Z"/>
      </g>
      <g transform="translate(80 69)">
        <rect width="45" height="32" rx="4" fill="none" stroke="#235846" stroke-width="3.5"/>
        <path fill="none" stroke="#235846" stroke-width="3.5" d="M1 3 22 21 44 3"/>
        <path fill="#df6a4b" d="M22 14c-10-11-21 1 0 14 21-13 10-25 0-14"/>
        <text x="64" y="28" font-size="35" fill="#235846" letter-spacing="1">跟著垃圾車逛台灣</text>
      </g>
      <text x="75" y="213" font-size="65" fill="#{theme.body}" letter-spacing="6">{escape(NAMES[slug])}</text>
      <text x="71" y="328" font-size="{size}" stroke="#203f36" stroke-width="2.4">{escape(name)}</text>
      <g transform="translate(96 388)" fill="#516c62">
        <path fill-rule="evenodd" d="M0 15Q-16 0-16-9a16 16 0 1 1 32 0Q16 0 0 15M-6-9a6 6 0 1 0 12 0 6 6 0 0 0-12 0"/>
        <text x="32" y="7" font-size="37">{escape(place)}</text>
      </g>
      {postmark(f'No. {number:02}')}""")


def night_patrol():
    """The collector's night edition shares its hand-drawn vehicle with the album."""
    truck = (ROOT / "assets/sectools-truck.svg").read_text("utf-8")
    towers = []
    for i, height in enumerate((60, 84, 46, 58, 75, 36, 72, 130, 80, 52, 104, 52, 81, 114, 72, 57, 119, 82, 71, 108)):
        x, y = i * 62 - 12, 478 - height
        windows = "#6092a5" if i % 3 else "#d4a766"
        towers.append(f'<rect x="{x}" y="{y}" width="51" height="{height}" rx="5" fill="#254660"/>'
                      f'<path d="M{x+8} {y+16}h36m-36 17h36" stroke="{windows}" stroke-width="7" stroke-dasharray="7 6"/>')
    stars = "".join(f'<use href="#star" transform="translate({x} {y}) scale({r})"/>'
                    for x, y, r in [(98, 134, .7), (495, 105, .8), (658, 122, .45), (941, 75, .6),
                                    (382, 147, .5), (562, 331, .65), (1126, 249, .7), (734, 68, .5)])
    return f"""<!doctype html><html lang="zh-Hant-TW"><meta charset="utf-8"><body style="margin:0">
    <svg viewBox="0 0 1200 630" width="1200" height="630" font-family="Arial, PingFang TC, Noto Sans CJK TC, sans-serif"
         font-weight="700" fill="#fff5de" stroke-linejoin="round" stroke-linecap="round">
      <defs>
        <linearGradient id="night" x2="0" y2="1">
          <stop stop-color="#091930"/><stop offset="1" stop-color="#34657e"/>
        </linearGradient>
        <pattern id="trim" width="96" height="12" patternUnits="userSpaceOnUse" patternTransform="skewX(-35)">
          <rect width="26" height="12" fill="#80c8d3"/><rect x="48" width="26" height="12" fill="#f6a156"/>
        </pattern>
        <path id="star" fill="#ffda83" d="M0-16Q2-2 14 0 2 2 0 16-2 2-14 0-2-2 0-16"/>
      </defs>
      <rect width="1200" height="630" fill="url(#night)"/>
      <path d="M0 451q137-142 279-64t285-83 216 92 289-68l131 88v80H0Z" fill="#36617b"/>
      <path d="M0 470q115-101 227-57t255-19 224 1 246-41 248 27v100H0Z" fill="#30536d"/>
      {''.join(towers)}
      <path d="M0 475h1200v155H0Z" fill="#0e223b"/>
      <path d="M0 480h1200v72H0Z" fill="#365671"/>
      <path d="M0 536H1200" stroke="#8cb6c2" stroke-dasharray="34 32" stroke-width="6"/>
      <path fill="url(#trim)" d="M0 0H1200V12H0ZM0 618H1200V630H0Z"/>
      <path d="M547 96a68 68 0 1 0 76 83 63 63 0 0 1-76-83Z" fill="#ffdc8a"/>
      {stars}
      <path fill="#8ed2dd" d="M826 62v29a11 9 0 1 0 7 8V74l19 7v-12ZM980 199v31a11 9 0 1 0 7 8v-20l23-6v14a11 9 0 1 0 7 8v-35Z"/>
      <g transform="translate(1068 121) rotate(12)" fill="#ffd989" text-anchor="middle">
        <g fill="none" stroke="#ffd989" stroke-width="3">
          <circle r="70"/><circle r="62" stroke-width="1.6"/><path d="M-52-22H52M-52 22H52"/>
        </g>
        <text y="-33" font-size="15" letter-spacing="2">TAIWAN</text>
        <text y="11" font-size="32">No. {len(THEMES)+1}</text>
        <text y="46" font-size="16" letter-spacing="2">BONUS</text>
      </g>
      <text x="67" y="91" font-size="35" fill="#a7dae1" letter-spacing="2">跟著垃圾車逛台灣</text>
      <text x="65" y="223" font-size="68" fill="#ffb96b">SecTools.tw</text>
      <text x="60" y="346" font-size="111" stroke="#fff5de" stroke-width="2" letter-spacing="4">夜巡號</text>
      <svg x="509" y="145" width="681" height="377">{truck}</svg>
      <text x="600" y="597" text-anchor="middle" font-size="30" fill="#b3d9df" letter-spacing="1.5">tpe-trash-countdown.sectools.tw/trucks/</text>
    </svg></body></html>"""


def cover():
    return frame(f"""
      <circle cx="122" cy="128" r="64" fill="#ffda7a"/>
      <path fill="#dbeae9" d="M-10 164q0-38 38-38a48 48 0 0 1 95 11q28 0 28 27Z"/>
      {road(False)}
      <g style="{trucks.colors(trucks.THEMES[''])}">{trucks.landmark('', 233, 254, 2.5)}</g>
      <g style="{trucks.colors(trucks.THEMES['new-taipei'])}">{trucks.landmark('new-taipei', 657, 282, 2.18)}</g>
      {car("new-taipei", 64, 1.9)}
      {car("", 438, 2.27)}
      {car("taitung", 855, 1.96)}
      <path fill="#ba523a" d="M253 260v29a10 8 0 1 0 6 7V272l17 6v-10Z"/>
      <path fill="#4167aa" d="M1024 243v31a11 9 0 1 0 7 8V257l23-6v14a11 9 0 1 0 7 8V234Z"/>
      <text x="600" y="140" text-anchor="middle" font-size="90" stroke="#203f36" stroke-width="2.4">跟著垃圾車逛台灣</text>
      <text x="600" y="211" text-anchor="middle" font-size="38" letter-spacing="4" fill="#417461">{len(THEMES)} 款縣市小車明信片</text>
      {postmark("台灣", cover=True)}""")


def sticker_cover(scene):
    samples = []
    for name in stickers.pair(scene):
        data = b64encode((ROOT / f"assets/stickers/{name}.webp").read_bytes()).decode("ascii")
        samples.append(f'<img src="data:image/webp;base64,{data}" width="228" alt="">')
    heading, punch = scene["headline"]
    region = stickers.landscape(scene)
    color = trucks.THEMES[region].light
    return f"""<!doctype html><html lang="zh-Hant-TW"><meta charset="utf-8">
    <style>
      body {{ margin:0; background:#fffaf0; color:#193f35; font:700 32px/1.4 "PingFang TC","Noto Sans CJK TC",sans-serif; }}
      main {{ display:flex; height:516px; align-items:center; justify-content:space-between; margin:6px 48px 0; }}
      b {{ display:block; font-size:62px; margin:16px 0; font-weight:900; }}
      span {{ color:#17734c; background:linear-gradient(transparent 76%, #ffcf64 76%, #ffcf64 93%, transparent 93%); }}
      section {{ font-size:28px; }}
      article {{ display:flex; gap:18px; justify-content:center; align-items:center; background:#{color}80; padding:44px 22px;
        border:3px solid #193f35; border-radius:38px; box-shadow:7px 8px #193f35; }}
      .panorama {{ width:1200px; height:108px; }}
      .mini-truck {{ width:62px; position:absolute; left:300px; bottom:4px; }}
    </style><body>
    <main>
      <section>貼圖小劇場　／　{scene["tab"]}<b>{heading}<br><span>{punch}</span></b>跟著垃圾車逛台灣 · LINE 動態貼圖</section>
      <article>{"".join(samples)}</article>
    </main>{trucks.skyline(region)}
    </body></html>"""


RENDER = """
const { chromium } = require('playwright');
(async () => {
  const cards = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  try {
    const page = await browser.newPage({ viewport: {width: 1200, height: 630}, offline: true });
    for (const [key, html] of Object.entries(cards)) {
      await page.setContent(html);
      await page.evaluate(() => Promise.all([...document.images].map(img => img.decode())));
      await page.screenshot({ path: 'assets/postcards/' + key + '.png' });
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
"""

if __name__ == "__main__":
    special = {"album": cover, "sectools": night_patrol}
    keys = sys.argv[1:] or [*special, *THEMES, "stickers"]
    postcards = {}
    for key in keys:
        if key == "stickers":
            postcards.update({f"stickers-{k}": sticker_cover(scene) for k, scene in stickers.SCENES.items()})
        else:
            postcards[key] = special[key]() if key in special else postcard(key)
    subprocess.run(["node", "-e", RENDER], cwd=ROOT, input=json.dumps(postcards), text=True, check=True)

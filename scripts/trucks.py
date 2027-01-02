"""Build the local mascot and streetscape as inline SVG, with no runtime requests."""
from typing import NamedTuple

from landmarks_north import SCENES as NORTH
from landmarks_west import SCENES as WEST
from landmarks_east import SCENES as EAST

LANDMARKS = {**NORTH, **WEST, **EAST}


class Theme(NamedTuple):
    body: str
    cab: str
    stripe: str
    land: str
    shade: str
    light: str
    accent: str
    landscape: str


# Truck paint and a softer palette for the landmark behind it and in the footer.
THEMES = {
    "": Theme("22684a", "428966", "ffd06a", "74b5a4", "478c7c", "bddfd1", "edac58", "city"),
    "new-taipei": Theme("b74837", "d96a46", "ffc663", "508578", "365e57", "efcf9a", "e75432", "hill"),
    "keelung": Theme("225c88", "428bae", "ffd45c", "478fa8", "326681", "a7d4d9", "ef9a3a", "port"),
    "taoyuan": Theme("a93d64", "cf6181", "ffbd80", "928ac0", "6f689d", "d9d4ee", "f28b71", "city"),
    "hsinchu-city": Theme("1d7780", "48a2a1", "f7ca64", "c17554", "516f68", "eac69c", "edac47", "city"),
    "hsinchu-county": Theme("465c9d", "6d84bc", "ffa755", "75919d", "415f6b", "bddace", "d96341", "hill"),
    "yilan": Theme("55752d", "87a049", "fce38d", "75aa77", "4e846e", "b9dbba", "eda74c", "coast"),
    "miaoli": Theme("b63856", "dc5b72", "ffcf86", "cc7f59", "93523b", "f2cc9f", "65885b", "hill"),
    "taichung": Theme("8e523d", "c47a4a", "ffce83", "cda174", "668486", "f6dfb9", "dd7450", "city"),
    "yunlin": Theme("39784c", "65a05c", "fcd571", "ce754d", "45756b", "f8d794", "df9d28", "farm"),
    "chiayi-city": Theme("9d4531", "c96d42", "ffcb62", "ba794b", "7f553d", "edd0a4", "f49b48", "city"),
    "chiayi-county": Theme("995045", "ba6d52", "f5d99f", "65966f", "355f56", "a9cbb2", "d45139", "forest"),
    "tainan": Theme("b55520", "dc7f28", "ffdb64", "bd6545", "516a5d", "ebbe8e", "f2b441", "town"),
    "kaohsiung": Theme("116587", "268ca4", "ffb656", "5598a9", "386982", "b9dce0", "ee8756", "port"),
    "hualien": Theme("367473", "5c9493", "ffbac0", "689594", "476e73", "b6d6c9", "f6b476", "coast"),
    "taitung": Theme("3866a1", "5387bf", "ffb85b", "df5e46", "4777a0", "ffdfa1", "f9ac42", "farm"),
    "penghu": Theme("047b83", "30a4a1", "ffafa0", "679898", "41676b", "a6deda", "f58a74", "coast"),
    "kinmen": Theme("ac4631", "cb6845", "fbc76b", "cd6948", "805046", "f5ce9e", "edae51", "town"),
    "lienchiang": Theme("354c83", "506ca3", "76e4df", "81a7c4", "455c83", "cfdeec", "ce5b4c", "coast"),
}

# Local emblems sit on the roof at (0,0), in a roughly 56 × 44 space above it.
ROOFS = {
    # 小籠包與竹蒸籠
    "": """
      <path d="M-9-31q-5-4 0-9m13 8q-5-6 0-12" stroke="#96b9a3" stroke-width="3" fill="none"/>
      <path fill="#fff2d3" stroke="#d59c54" stroke-width="2.6" d="M-22-9q-3-9 11-15l7-6 5 3 5-2 6 6q13 5 10 14z"/>
      <path d="M-6-23q-7 5-7 10M0-24q-3 6-2 11m9-10q6 6 6 10" stroke="#e6b674" stroke-width="2.7" fill="none"/>
      <rect x="-26" y="-12" width="52" height="13" rx="4" fill="#ce8745"/>
      <rect x="-28" y="-13" width="56" height="5" rx="2.5" fill="#ffcc72"/>
      <path d="M-12-7v5M12-7v5" stroke="#f2b65d" stroke-width="4"/>""",
    # 平溪天燈
    "new-taipei": """
      <path fill="#e75134" d="M-20-33Q0-45 20-33L11-5H-11Z"/>
      <path fill="#ff8d42" d="M-20-33 0-28 20-33Q0-46-20-33"/>
      <path fill="#ffba54" d="M0-28 20-33 11-5H0Z"/>
      <path fill="#fff0ae" d="m-10-24 6 6-4 7-6-6z"/>
      <rect x="-11" y="-6" width="22" height="6" rx="3" fill="#8b442d"/>""",
    # 基隆港船長帽
    "keelung": """
      <path fill="#fffdf3" stroke="#36627b" stroke-width="2.8" d="M-19-9q-21-15 3-20l16-5 16 5q24 5 3 20z"/>
      <path d="M-21-12H21V-4Q20 3-3 1H-19Z" fill="#253f5a"/>
      <path d="M-18-10H18" stroke-width="4" stroke="#f5bd45"/>
      <circle cy="-21" r="6" fill="#f4b644"/>""",
    # 水蜜桃
    "taoyuan": """
      <path fill="#478c55" d="M0-22q-3-20 23-18Q18-23 0-22"/>
      <path fill="#f3898f" d="M0-26C-22-39-32-7 0 1 34-7 22-38 0-26"/>
      <path d="M0-26Q8-18 4-10" fill="none" stroke="#d35470" stroke-width="3"/>
      <path d="M-14-17q0-5 5-5" stroke="#ffd2bd" stroke-width="4" fill="none"/>""",
    # 風城風車
    "hsinchu-city": """
      <path d="M1-21V0" stroke="#946b45" stroke-width="4"/>
      <path d="M0-21-15-34 0-43Z" fill="#f6ae36"/>
      <path d="M0-21 13-36 22-21Z" fill="#ea634c"/>
      <path d="M0-21 15-8 0 1Z" fill="#78b366"/>
      <path d="M0-21-13-6-22-21Z" fill="#3d91af"/>
      <circle cy="-21" r="5" fill="#ffeb9a"/>""",
    # 新埔柿子
    "hsinchu-county": """
      <rect x="-23" y="-25" width="46" height="26" rx="13" fill="#ed772e"/>
      <ellipse cy="-12" rx="12" ry="13" fill="#ff9d39"/>
      <path d="M-16-31-5-29 1-36 6-29 17-31 10-23 2-20-9-23Z" fill="#417447"/>
      <path d="M-15-13q1-5 5-5" stroke="#ffda86" stroke-width="3.5" fill="none"/>""",
    # 三星蔥
    "yilan": """
      <path d="M-11-4-22-32M-4-3-3-39M5-2 17-35M12-3 25-23" stroke="#4e954b" stroke-width="9"/>
      <path d="M-13-22-7-5M6-19 2-5" stroke="#9ec559" stroke-width="8"/>
      <path d="M-14-12-10-3M0-13V-4M13-11 9-3" stroke="#e5e8ab" stroke-width="8"/>
      <path d="M-15-9H14" stroke="#dfa747" stroke-width="6"/>""",
    # 大湖草莓
    "miaoli": """
      <path fill="#e84654" d="M0 1Q-38-32 0-29 38-32 0 1"/>
      <path fill="#43844a" d="M0-24Q-16-21-20-33l13 1 4-10 8 10 14-3Q17-23 0-24"/>
      <path d="M-10-19v1m10-2v1m10 0v1m-14 6v1m8-1v1" stroke="#ffe6ad" stroke-width="3.4"/>""",
    # 珍珠奶茶
    "taichung": """
      <g transform="rotate(8 0 -15)">
        <path d="M6-27V-44" stroke="#5f4135" stroke-width="6"/>
        <path fill="#eab578" stroke="#aa683d" stroke-width="2.5" d="M-16-32H16L12-1H-12Z"/>
        <path d="M-18-32H18" stroke="#ba753e" stroke-width="7"/>
        <path d="M-17-33H17" stroke="#ffe5b3" stroke-width="4"/>
        <path d="M-7-8h.1m7 1h.1m7-2h.1M-5-16h.1m9 0h.1" stroke="#573830" stroke-width="6"/>
      </g>""",
    # 北港花生
    "yunlin": """
      <g transform="rotate(-32 0 -15)">
        <path fill="#edb451" stroke="#ae692f" stroke-width="2.5" d="M0-18C28-33 32 3 5-4Q0-6-6-4C-34 3-27-33 0-18Z"/>
        <path stroke="#c48337" stroke-width="2" fill="none" d="M-16-18-11-7M-9-17-5-8M-19-10-8-15M6-15 10-7M12-18 16-8M6-9 18-15"/>
      </g>
      <path fill="#669d52" d="M-6-20Q-24-20-24-34-8-34-6-20M-6-20Q-10-39 4-40 6-28-6-20"/>""",
    # 雞肉飯
    "chiayi-city": """
      <path d="M6-12 27-38M9-9 34-32" stroke-width="3.5" stroke="#804b30"/>
      <path fill="#fff2d6" stroke="#daa263" stroke-width="2" d="M-22-16Q-17-33 0-30 18-31 22-16Z"/>
      <path d="M-12-24-5-20M-3-26 5-22M6-27 13-24" stroke="#cf8746" stroke-width="4"/>
      <path fill="#387f89" d="M-24-17H24Q20 0 0 0T-24-17"/>
      <path d="M-23-16H23M-7-1H7" stroke="#205867" stroke-width="4"/>""",
    # 阿里山高山茶
    "chiayi-county": """
      <path fill="#458356" d="M0-15Q-19-13-23-35-3-33 0-15"/>
      <path fill="#80af48" d="M0-15Q-1-38 21-42 20-20 0-15"/>
      <path d="M16-16Q33-19 24-7L15-5" fill="none" stroke="#458875" stroke-width="5"/>
      <path fill="#6caa91" d="M-21-18H20Q18 1 0 1T-21-18"/>
      <path d="M-19-17H19" stroke="#286c59" stroke-width="4"/>""",
    # 玉井芒果
    "tainan": """
      <path d="M6-26Q13-43 28-33 20-21 6-26" fill="#4c8743"/>
      <path d="M-22-9Q-13-40 7-32C33-21 10 7-13-1Q-23-2-22-9" fill="#ffb429"/>
      <path fill="#ed7141" d="M-6-29Q18-43 19-19 11-32-6-29"/>
      <path d="M-13-11q3-7 7-9" fill="none" stroke="#ffe59c" stroke-width="4"/>""",
    # 港都貨櫃
    "kaohsiung": """
      <rect x="-25" y="-18" width="28" height="18" rx="2" fill="#dc6744"/>
      <rect x="5" y="-18" width="25" height="18" rx="2" fill="#e7aa37"/>
      <rect x="-11" y="-37" width="29" height="17" rx="2" fill="#219690"/>
      <path d="M-18-13v8m7-8v8m7-8v8m16-8v8m6-8v8m6-8v8M-4-33v8m7-8v8m7-8v8" stroke="#ffefd2" opacity=".65" stroke-width="2.5"/>""",
    # 花蓮麻糬
    "hualien": """
      <path d="M-29-2Q-30-29-14-29 1-29 2-2Z" fill="#eda3ac"/>
      <path d="M-7-2Q-4-32 12-25 25-22 26-2Z" fill="#f9dcbd" stroke="#d69f77" stroke-width="2.5"/>
      <path d="M2-4Q8-25 17-4Z" fill="#924841"/>
      <path d="M-30-1H28" stroke="#ab7856" stroke-width="4"/>""",
    # 鹿野熱氣球
    "taitung": """
      <path d="M-8-12-5-2H5L8-12" fill="none" stroke="#81482b" stroke-width="2.6"/>
      <path fill="#f66349" d="M-8-10Q-28-32-9-41C8-49 31-33 8-10Z"/>
      <path fill="#ffcf56" d="M-3-10Q-13-33 0-43 13-33 3-10Z"/>
      <rect x="-6" y="-6" width="12" height="7" rx="2" fill="#b47436"/>""",
    # 仙人掌
    "penghu": """
      <path d="M0-2V-29M0-11Q-19-11-18-24M0-9Q19-9 17-20" fill="none" stroke="#489960" stroke-width="11"/>
      <circle cx="-18" cy="-31" r="6" fill="#e0567b"/>
      <circle cx="4" cy="-36" r="7" fill="#e0567b"/>
      <path d="M-1-24v3m3 13v2" stroke="#b5d785" stroke-width="3"/>""",
    # 燕尾脊
    "kinmen": """
      <path fill="#ce6640" d="M-33-24Q-10-9 0-25 15-9 33-24L20-6H-20Z"/>
      <path d="M-33-24Q-14-10 0-25 14-10 33-24" stroke="#92432d" stroke-width="4" fill="none"/>
      <path fill="#f9ce8a" d="M-18-7H18V0H-18Z"/>
      <path d="M-6-6V0M6-6V0" stroke="#854435" stroke-width="5"/>""",
    # 馬祖海鷗與藍眼淚
    "lienchiang": """
      <path d="M-22-22Q-10-25-2-14 9-29 22-26" stroke="#577f9d" stroke-width="5" fill="none"/>
      <path d="M-27-2Q-16-22 0-11T27-6V1H-27Z" fill="#42bbc5"/>
      <path d="M-23-4Q-16-13-9-10M2-5H5M14-4H17" stroke="#d4fffb" stroke-width="4" fill="none"/>""",
}


def colors(theme):
    return (f"--land:#{theme.land};--shade:#{theme.shade};--light:#{theme.light};"
            f"--accent:#{theme.accent};--paper:#fff9ec")


def landmark(slug, x, y, scale):
    shapes = "".join(line.strip() for line in LANDMARKS[slug].splitlines())
    return f'<g class="landmark" transform="translate({x} {y}) scale({scale})">{shapes}</g>'


def vehicle(slug):
    """Same smile, wheelbase and animated wheels for both sizes of truck."""
    t = THEMES[slug]
    roof = "".join(line.strip() for line in ROOFS[slug].splitlines())
    wheels = "".join(f'<g class="wheel"><circle cx="{x}" cy="119" r="13" fill="#263f3d"/>'
                     f'<circle cx="{x}" cy="119" r="5.5" fill="#fff6df"/>'
                     f'<rect x="{x-1}" y="108" width="2" height="4" rx="1" fill="#91a9a2"/></g>'
                     for x in (100, 190))
    return f"""<g class="truck" stroke-linecap="round" stroke-linejoin="round">
      <g transform="translate(122 58)">{roof}</g>
      <rect x="72" y="57" width="96" height="59" rx="11" fill="#{t.body}"/>
      <path d="M72 95h96v7H72z" fill="#{t.stripe}"/>
      <g fill="#fff"><circle cx="105" cy="75" r="3.6"/><circle cx="131" cy="75" r="3.6"/></g>
      <path d="M110 83q8 8 16 0" stroke="#fff" stroke-width="3.5" fill="none"/>
      <g fill="#ffb5a8" opacity=".85"><circle cx="98" cy="84" r="4"/><circle cx="138" cy="84" r="4"/></g>
      <path d="M168 72h24q6 0 9 5l13 18v21h-46z" fill="#{t.cab}"/>
      <path d="M174 78h17q3 0 5 3l9 13h-31z" fill="#e9f5ee"/>
      <rect x="207" y="104" width="8" height="5" rx="2" fill="#ffdc70"/>
      {wheels}
    </g>"""


def spring_trim():
    # Lanterns flank the local roof emblem. A tiny plum blossom paper-cut sits on the cab.
    lantern = """<path d="M0 0v9m0 22v10" stroke="#a63d2e" stroke-width="2"/>
      <path d="M-6 8H6V32H-6Z" fill="#a63625"/>
      <rect x="-13" y="10" width="26" height="20" rx="10" fill="#d84730"/>
      <ellipse cy="20" rx="7" ry="10" fill="#f76539"/>
      <path d="M-5 10H5M-5 30H5M0 12v16" stroke="#ffd482" fill="none" stroke-width="1.7"/>
      <path d="M-2 36H2L3 44H-3Z" fill="#df492c"/>"""
    return f"""<g class="spring-trim">
      <g transform="translate(55 0) scale(.86)">{lantern}</g>
      <g transform="translate(225 0) scale(1.08)">{lantern}</g>
      <g transform="translate(193 105)"><g class="paper-cut">
        <path d="M0-11 11 0 0 11-11 0Z" fill="#c73024" stroke="#ffe198" stroke-width="1.5"/>
        <path d="M0-3C-6-9-8 1-3 0-9 6 1 7 0 3 6 9 8-1 3 0 9-6-1-7 0-3" fill="#ffdf83"/>
      </g></g>
    </g>"""


def hero(slug, spring=False):
    t = THEMES[slug]
    sea = t.landscape in ("port", "coast")
    if sea:
        scenery = ('<path d="M8 114q12-8 24 0t24 0t24 0t24 0h100q12-8 24 0t24 0v14H8Z" fill="#c6e5e4"/>'
                   '<path d="M12 122h17m206-1h13" stroke="white" stroke-width="3" stroke-linecap="round"/>')
    else:
        scenery = ('<path d="M5 128Q37 84 77 111T190 99Q221 86 242 128" fill="#dfead3"/>'
                   '<rect x="220" y="70" width="32" height="44" rx="16" fill="#c8dfbb"/>'
                   '<path d="M236 101v25" stroke="#91b281" stroke-linecap="round" stroke-width="4"/>')
    # The east-coast balloon is already riding on the roof.
    local = (landmark(slug, -1, 54, .84) if slug != "taitung" else
             '<path fill="#8cb594" d="M4 127 39 68 66 118 80 90 101 127Z"/><path fill="#bbd597" d="M1 128Q49 93 102 128Z"/>')
    return f"""<svg class="truck-art" aria-hidden="true" viewBox="0 0 260 144" focusable="false" style="{colors(t)}">
      <circle cx="31" cy="64" r="17" fill="#ffdf90"/>
      <path fill="var(--light)" opacity=".72" d="M184 55q0-8 9-8a13 13 0 0 1 25 0q12-2 13 8z"/>
      {scenery}
      <g opacity=".87">{local}</g>
      <path class="road" d="M9 134H251" stroke="#b7cab9" fill="none" stroke-width="3" stroke-linecap="round" stroke-dasharray="14 10"/>
      <path class="note" fill="#{t.body}" d="M70 30v13a5 4 0 1 0 3 4V36l8 3v-5z"/>
      <path class="note n2" fill="#{t.cab}" d="M184 23v13a4.5 3.5 0 1 0 3 4V28l9-2v8a4.5 3.5 0 1 0 3 4V20z"/>
      <g transform="translate(8 0)">{vehicle(slug)}</g>{spring_trim() if spring else ""}
    </svg>"""


# The center of this panorama is always visible, even at a 320px viewport.
def streetscape(kind):
    if kind in ("port", "coast"):
        shapes = ['<path fill="#cfe5e3" d="M0 81q60-10 120 0t120 0t120 0t120 0t120 0t120 0t120 0t120 0t120 0t120 0v15H0Z"/>']
        for x, size in ((105, .8), (205, .5), (462, .92), (717, .6), (1002, 1.05)):
            shapes.append(f'<g transform="translate({x} 88) scale({size}) translate(0 -88)"><path d="M0 81 22 46V81Z" fill="var(--land)"/>'
                          '<path d="M25 81V59L40 81Z" fill="var(--accent)"/>'
                          '<path d="M-3 84h46l-7 6H4z" fill="var(--shade)"/></g>')
        for x in range(16, 1200, 86):
            shapes.append(f'<path d="M{x} 89h18m8-4h10" fill="none" stroke="white" stroke-width="2"/>')
        if kind == "port":
            shapes.append('<path fill="var(--land)" d="M260 79V43h20V19h12v24h21v23h18V41h30v38zm529 0V58h21V28h36v51h-12V41h-9v38h-6v-9h-16v9zM851 79V49h40V33h18v46Z"/>'
                          '<path fill="none" stroke="var(--paper)" stroke-width="4" stroke-dasharray="4 5" d="M264 56h45m-45 9h45m32-12h18m0 9h-18m518-7h43m-43 9h43"/>')
        else:
            shapes.append('<path fill="var(--land)" d="M280 80q40-7 55-31t41 0l33 31M800 80l26-22 19 7 22-35 25 30 57 20"/>')
        return "".join(shapes)
    shapes = []
    if kind in ("farm", "hill", "forest"):
        shapes.append('<path fill="#bad4a6" d="M0 94V75Q130 44 227 77T435 77Q510 49 600 85Q700 45 780 71T1002 66Q1094 52 1200 75V94Z"/>')
        if kind == "farm":
            shapes.append('<path d="M0 90Q211 49 307 77T641 78T965 75T1200 82V94H0" fill="#edd486"/>')
    for i, x in enumerate((8, 100, 195, 298, 412, 465, 687, 780, 874, 973, 1070, 1156)):
        if kind == "forest" or (kind in ("farm", "hill") and i % 3 == 1):
            shapes.append(f'<path fill="#6d9d7f" d="M{x} 94l18-49 18 49z"/>'
                          f'<path fill="#96b495" d="M{x+24} 94l17-36 17 36z"/>')
        elif kind in ("town", "farm", "hill"):
            shapes.append(f'<g transform="translate({x} 0)"><path d="M4 94V72H45V94" fill="var(--light)"/>'
                          '<path d="M-2 74 24 56 51 74Z" fill="var(--land)"/>'
                          '<path d="M21 94V82h8v12M9 81h6v6H9zm25 0h6v6h-6z" fill="var(--shade)"/></g>')
        else:
            h = (36, 56, 29, 40, 37, 47, 55, 42, 28, 57, 38, 42)[i]
            shapes.append(f'<g transform="translate({x} {94-h})"><rect width="39" height="{h}" rx="3" fill="var(--light)"/>'
                          '<path d="M8 8h5m5 0h5m5 0h5M8 16h5m5 0h5m5 0h5" stroke="var(--paper)" stroke-width="4"/></g>')
    return "".join(shapes)


def skyline(slug):
    t = THEMES[slug]
    sea = t.landscape in ("port", "coast")
    if sea:
        front = '<path fill="none" stroke="var(--shade)" stroke-width="2.3" stroke-linecap="round" d="M390 54q6-6 12 0 6-8 13-4m367-21q6-6 12 0 6-8 13-4"/>'
    else:
        front = "".join(f'<g transform="translate({x} 94) scale({size})"><rect x="-12" y="-38" width="24" height="30" rx="12" fill="#7fb18a"/>'
                        '<path d="M0 0V-18" stroke="#537c62" stroke-width="3"/></g>'
                        for x, size in [(83,.8),(174,1.1),(247,.7),(267,1),(388,1.4),(520,1),(669,.8),(747,1.3),(767,.9),(914,1.4),(1070,1),(1134,.8)])
    return f"""<div class="skyline" aria-hidden="true">
    <svg class="panorama" viewBox="0 0 1200 108" preserveAspectRatio="xMidYMax slice" focusable="false" style="{colors(t)}" stroke-linejoin="round" stroke-linecap="round">
      <circle cx="662" cy="42" r="21" fill="#f8d587"/>
      <path fill="#dfebe2" d="M0 95V80Q126 31 224 72T414 63T598 74Q714 33 788 68T957 66Q1069 28 1200 80V95Z"/>
      <g fill="#dbe7e7"><path d="M456 39q0-10 13-10 9-23 31-7 14-1 14 17zM697 27q2-10 12-9 13-19 28 0 10-2 14 9z"/></g>
      <g opacity=".72">{streetscape(t.landscape)}{front}</g>
      {landmark(slug, 540, 6, 1)}
      <path fill="#dce7db" d="M0 94H1200V108H0Z"/>
      <path d="M0 101H1200" stroke="white" stroke-width="2.5" stroke-dasharray="13 14"/>
    </svg>
    <svg class="mini-truck" viewBox="68 6 151 129" focusable="false">{vehicle(slug)}</svg>
  </div>"""

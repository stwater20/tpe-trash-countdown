"""Western Taiwan landmarks on a 120 × 88 drawing grid."""

SCENES = {
    # 苗栗｜龍騰斷橋
    "miaoli": """
<path fill="var(--shade)" d="M9 88V29h7v-8l7 2v-9h8v6l8 2v12l8 2v16l-5 4v32H29V67c0-11-6-16-12-15v36zm49 0V53l7-3v-9l8 1v-9l8-4v-7h7v-8l7 1V7h8v5l8 3v73H97V56c0-8-4-13-10-13-10 0-18 8-18 19v26z"/>
<path fill="var(--land)" d="M12 88V30h7v-7l8 2v-9h5v7l5 1v12l7 2v12h-1c-5 0-10 4-10 11v27h-4V67c0-11-6-16-12-15v36zm50 0V54l6-2v-9l8 1v-10l8-4v-6h7v-7l7 1V9h4v5l6 3v71H97V56c0-8-4-13-10-13-10 0-18 8-18 19v26z"/>
<path fill="none" stroke="var(--light)" stroke-width="2.2" stroke-linecap="round" d="M16 39h15m-10 5h12m-18 36h10m8-8h8m43-35h15m-4-8h10m-4 34h6m-6 10h6m-44 7h6"/>
<path fill="none" stroke="var(--shade)" stroke-width="2.5" stroke-linecap="round" d="M75 48l7 3m1-7 4 5m3-7 1 7m4-6-2 7m6-3-4 6m-78-2 2 5m5-4 1 5m5-4-2 6"/>
""",

    # 台中｜臺中國家歌劇院
    "taichung": """
<path fill="var(--shade)" d="M12 26q0-5 5-6L97 8l15 14v66H12z"/>
<path fill="var(--land)" d="M9 27q0-5 5-6L98 9q5-1 5 4v75H9z"/>
<path fill="var(--light)" d="M13 28q0-3 3-4l81-12q3-1 3 2v34c-8-1-9-15-19-17-11-2-16 14-29 14-9 0-14-9-23-9-7 0-12 7-16 13z"/>
<path fill="var(--shade)" d="M13 62c10-4 10-19 20-20 9 0 8 14 14 20 5 6 15 8 15 18 0 4-2 6-4 8H16c-3-3-3-7-3-11zm53-5c0-10 6-22 15-22 7 0 9 8 10 14 1 5 4 9 8 11v19c-6 2-13-2-17-6-5-6-16-5-16-16z"/>
<path fill="none" stroke="var(--paper)" stroke-width="2.3" stroke-linecap="round" d="M22 62c5-4 5-13 10-15m40 6q2-9 9-13M22 29l68-10"/>
<path fill="var(--accent)" d="M66 79q0-4 4-4h7q4 0 4 4v9H66z"/>
""",

    # 雲林｜北港朝天宮
    "yunlin": """
<path fill="var(--light)" d="M23 42h74v42H23z"/>
<path fill="var(--land)" d="M18 83h84q4 0 4 5H14q0-5 4-5zM25 57h8v27h-8zm21 0h7v27h-7zm21 0h7v27h-7zm20 0h8v27h-8z"/>
<path fill="var(--shade)" d="M33 84V70a7 7 0 0 1 14 0v14zm20 0V68a7 7 0 0 1 14 0v16zm21 0V70a7 7 0 0 1 14 0v14zM9 52q14 9 25-8h52q11 17 25 8-5 13-24 10H33Q14 65 9 52zM24 28q10 7 19-8h34q9 15 19 8-3 10-17 9H41q-14 1-17-9z"/>
<path fill="var(--land)" d="M10 48q15 8 25-9h50q10 17 25 9-6 12-24 10H34q-18 2-24-10zM25 24q11 7 19-9h32q8 16 19 9-4 10-17 8H42q-13 2-17-8z"/>
<path fill="none" stroke="var(--accent)" stroke-width="2.7" stroke-linecap="round" d="M12 48q14 8 23-9h50q9 17 23 9M27 24q10 7 17-9h32q7 16 17 9M47 15q-3-2-2-6 1-3 4-2m24 8q3-2 2-6-1-3-4-2m-11 7V5"/>
<path fill="var(--accent)" d="M55 34h10v6H55z"/>
<path fill="var(--paper)" d="M35 67h4v4h-4zm46 0h4v4h-4z"/>
""",

    # 嘉義市｜射日塔
    "chiayi-city": """
<path fill="var(--light)" d="M33 76h54l11 12H22z"/>
<path fill="var(--land)" d="M35 24q0-5 4-9l6-4h29l9 6 4 10v61H35z"/>
<path fill="var(--shade)" d="M66 10h10l8 7 3 10v61H68V40c0-8-4-15-4-22z"/>
<path fill="var(--paper)" d="M49 15h9q-1 11 5 22l2 16v35H50V49c0-9-4-16-8-20z"/>
<path fill="var(--accent)" d="M56 22h4q0 9 6 20l1 17v20h-6V49q-1-8-5-15z"/>
<path fill="none" stroke="var(--accent)" stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M42 14l1-6 9 6m13-3 1-6 7 7"/>
<path fill="none" stroke="var(--light)" stroke-width="2.1" stroke-linecap="round" d="M39 41h7m-7 8h7m-7 8h7m-7 8h7m-7 8h7m27-33h10m-10 8h10m-10 8h10"/>
<path fill="var(--shade)" d="M53 88v-9a5 5 0 1 1 10 0v9z"/>
""",

    # 嘉義縣｜阿里山森林鐵路、扁柏
    "chiayi-county": """
<path fill="var(--shade)" d="M78 88V45h5v43zm22 0V32h5v56z"/>
<path fill="var(--land)" d="M64 53l12-17h-8l12-18 12 18h-8l12 17H64zm20-6 15-22h-8l12-20 12 20h-8l13 22H84z"/>
<path fill="var(--light)" d="M82 42h31q4 0 4 4v27H81V45q0-3 1-3z"/>
<path fill="var(--shade)" d="M87 48h9v12h-9zm15 0h9v12h-9zM78 70h40v7H78z"/>
<path fill="var(--accent)" d="M10 63q0-7 7-8l15-2 4-17q1-4 5-4h29q6 0 7 6l4 37H11z"/>
<path fill="var(--paper)" d="M13 65h66v6H13zM40 40q0-2 2-2h10v13H38zm17-2h10q3 0 3 3l2 10H57zM17 58a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"/>
<path fill="var(--shade)" d="M30 55h4v8h-4zm-8 1h4v7h-4zm-8 17h66v6H14z"/>
<path fill="var(--shade)" d="M6 85h113v3H6z"/>
<circle fill="var(--shade)" cx="25" cy="79" r="7"/><circle fill="var(--shade)" cx="65" cy="79" r="7"/>
<circle fill="var(--light)" cx="25" cy="79" r="2.5"/><circle fill="var(--light)" cx="65" cy="79" r="2.5"/>
<circle fill="var(--shade)" cx="93" cy="79" r="6"/><circle fill="var(--shade)" cx="109" cy="79" r="6"/>
""",

    # 台南｜赤崁樓
    "tainan": """
<path fill="var(--shade)" d="M14 59h92l7 29H7z"/>
<path fill="var(--land)" d="M16 60h84l7 28H9z"/>
<path fill="var(--light)" d="M23 38h74v24H23zM38 22h44v21H38zM92 74h12l4 14H89z"/>
<path fill="var(--accent)" d="M25 42h7v18h-7zm63 0h7v18h-7zM40 22h6v15h-6zm34 0h6v15h-6z"/>
<path fill="var(--shade)" d="M39 62V50a5 5 0 0 1 10 0v12zm16 0V50a5 5 0 0 1 10 0v12zm16 0V50a5 5 0 0 1 10 0v12zM51 34v-8h6v8zm12 0v-8h6v8zM45 88V77a13 13 0 0 1 26 0v11z"/>
<path fill="var(--shade)" d="M14 38q15 7 26-7h40q11 14 26 7-7 10-26 9H40q-19 1-26-9zm16-17q11 5 19-10h22q8 15 19 10-4 8-19 7H49q-15 1-19-7z"/>
<path fill="var(--accent)" d="M14 34q15 7 26-7h40q11 14 26 7-7 9-26 8H40q-19 1-26-8zm16-17q11 5 19-10h22q8 15 19 10-4 8-19 7H49q-15 1-19-7z"/>
<path fill="none" stroke="var(--paper)" stroke-width="2" stroke-linecap="round" d="M45 32h30M52 12h16M16 72h21m-17 6h17m42-6h8m-9 6h8m8 0h9m-10 5h12"/>
""",

    # 高雄｜高雄85大樓、港灣帆船
    "kaohsiung": """
<path fill="var(--shade)" d="M11 88V46l8-6h18V19l8-5h7V8h8v6h12l6 5v21h16v48H73V55H35v33z"/>
<path fill="var(--land)" d="M10 88V46l9-4h19V20l6-5h19l6 5v22h19v46H73V55H35v33z"/>
<path fill="var(--light)" d="M18 45h10v43H18zm27-25h10v29H45zm29 26h8v30h-8z"/>
<path fill="none" stroke="var(--paper)" stroke-width="1.8" stroke-linecap="round" d="M47 25h15M47 31h15m-15 6h15m-15 6h15m-43 9h12m-12 8h12m-12 8h12m-12 8h12m43-24h7m-7 8h7m-7 8h7"/>
<path fill="none" stroke="var(--shade)" stroke-linecap="round" stroke-width="2.2" d="M55 15V4m45 75V60"/>
<path fill="var(--paper)" d="M101 60q7 6 13 17h-13z"/>
<path fill="var(--accent)" d="M98 64v14H87zM85 81h32l-5 7H91z"/>
""",
}

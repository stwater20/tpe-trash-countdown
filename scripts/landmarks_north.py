"""Northern Taiwan landmarks, in the shared 120 × 88 illustration space."""

SCENES = {
    # 台北 101
    "": """
      <path fill="var(--shade)" d="M58 15V4a2 2 0 0 1 4 0v11z"/>
      <path fill="var(--land)" d="M53 18v-7h14v7zM42 88l6-22h24l6 22z"/>
      <path fill="var(--light)" d="M53 68h6v20H49z"/>
      <path fill="var(--shade)" d="M70 68h3l5 20h-9z"/>
      <path fill="var(--land)" d="M43 16h34l-4 8H47zM43 23h34l-4 8H47zM43 30h34l-4 8H47zM43 37h34l-4 8H47zM43 44h34l-4 8H47zM43 51h34l-4 8H47zM43 58h34l-4 8H47zM43 65h34l-4 6H47z"/>
      <path fill="var(--shade)" d="M65 16h12l-4 7h4l-4 7h4l-4 7h4l-4 7h4l-4 7h4l-4 7h4l-4 7h4l-4 6h-8z"/>
      <path stroke="var(--light)" stroke-width="2" d="M44 17h32M44 24h32M44 31h32M44 38h32M44 45h32M44 52h32M44 59h32M44 66h32"/>
      <circle cx="58" cy="70" r="4" fill="var(--accent)"/>
      <path fill="var(--light)" d="M14 88V77q0-3 3-3h18l7 5v9zM77 88V76h11v-5h8q3 0 3 3v14z"/>
      <path stroke="var(--land)" stroke-width="3" d="M20 79v6m7-6v6m7-6v6m50-5v5m8-8v8"/>
    """,
    # 新北九份山城與紅燈籠茶樓
    "new-taipei": """
      <path fill="var(--shade)" d="M32 88V63h11V42h11V21h49v67z"/>
      <path fill="var(--light)" d="M48 44V20h39v24zM29 67V42h44v25zM10 88V64h46v24z"/>
      <path fill="var(--land)" d="M40 14Q56 17 64 6h21q9 10 25 8l-6 9H47zM20 35q16 3 25-8h20q10 11 25 8l-6 10H27zM3 57q15 2 24-8h21q10 11 25 8l-6 10H9z"/>
      <path fill="var(--shade)" d="M43 19h64l-3 4H47zM24 41h63l-3 4H27zM6 63h64l-3 4H9zM15 88V72h8v16zM28 88V72h8v16zM41 88V72h8v16z"/>
      <path stroke="var(--paper)" stroke-width="3" stroke-linecap="round" d="M50 15h14M31 36h13M13 58h12"/>
      <path fill="var(--light)" d="M65 88v-6h8v-6h8v-6h8v-6h8v-6h10v30z"/>
      <path stroke="var(--shade)" stroke-width="2" d="M96 65h11M89 71h18M82 77h25M75 83h32"/>
      <path fill="var(--accent)" d="M94 23h6v16h-6zM75 45h6v16h-6zM56 67h6v16h-6z"/>
      <g fill="var(--accent)">
        <ellipse cx="97" cy="30" rx="6" ry="6.5"/>
        <ellipse cx="78" cy="52" rx="6" ry="6.5"/>
        <ellipse cx="59" cy="74" rx="6" ry="6.5"/>
      </g>
      <path stroke="var(--paper)" stroke-width="2" stroke-linecap="round" d="M95 28v3M76 50v3M57 72v3"/>
    """,
    # 基隆港貨櫃船與碼頭起重機
    "keelung": """
      <path fill="var(--land)" d="M10 88l12-61h8L19 88zM28 28h7l10 60H34z"/>
      <path fill="var(--light)" d="M23 11h9v20h-9z"/>
      <path fill="none" stroke="var(--shade)" stroke-width="3" stroke-linejoin="round" d="M9 27L27 7l49 20M58 30v15m12-15v15"/>
      <rect x="5" y="24" width="78" height="7" rx="2" fill="var(--land)"/>
      <rect x="53" y="40" width="22" height="12" rx="2" fill="var(--accent)"/>
      <path fill="var(--shade)" d="M87 57V36h9v21z"/>
      <path fill="var(--accent)" d="M87 36h9v6h-9z"/>
      <path fill="var(--light)" d="M78 69V50h27v19z"/>
      <path stroke="var(--shade)" stroke-width="4" d="M82 56h6m4 0h8"/>
      <path fill="var(--land)" d="M30 68V55h21v13zM54 68V55h21v13z"/>
      <path stroke="var(--light)" stroke-width="2" d="M36 58v7m7-7v7m17-7v7m7-7v7"/>
      <path fill="var(--shade)" d="M17 65h99l-13 19H31z"/>
      <path fill="var(--accent)" d="M26 77h82l-5 7H31z"/>
      <circle cx="100" cy="71" r="3" fill="var(--paper)"/>
      <path fill="var(--light)" d="M4 84q9-8 18 0 9-8 18 0 9-8 18 0 9-8 18 0 9-8 18 0 9-8 18 0v4H4z"/>
    """,
    # 桃園國際機場航廈、管制塔與起飛的飛機
    "taoyuan": """
      <path fill="var(--light)" d="M16 88l4-52h14l5 52z"/>
      <path fill="var(--land)" d="M28 39h6l5 49H28z"/>
      <path stroke="var(--shade)" stroke-width="3" stroke-linecap="round" d="M27 12v12"/>
      <circle cx="27" cy="11" r="3" fill="var(--accent)"/>
      <path fill="var(--shade)" d="M8 24h38l-8 17H16z"/>
      <path fill="var(--land)" d="M6 26l7-6h28l7 6z"/>
      <path stroke="var(--paper)" stroke-width="5" d="M15 32h5m4 0h6m4 0h5"/>
      <path fill="var(--light)" d="M36 88V66h74v22z"/>
      <path fill="var(--land)" d="M31 68q19-23 43-6 23-17 42 6z"/>
      <path stroke="var(--shade)" stroke-width="8" d="M44 76h14m6 0h14m6 0h17"/>
      <path fill="var(--land)" d="M49 28l9-2 9 6 35-18q8-3 13 0 4 4-5 10L70 43q-8 3-12-2z"/>
      <path fill="var(--shade)" d="M80 28L65 9l8-2 22 14zM83 33l-4 19 8-3 13-23z"/>
      <path fill="var(--accent)" d="M49 28l9-2 9 6-10 6z"/>
      <path stroke="var(--paper)" stroke-width="2.5" stroke-linecap="round" d="M75 33l1-.5m5-2.5 1-.5m5-2.5 1-.5"/>
    """,
    # 新竹東門城（迎曦門）
    "hsinchu-city": """
      <path fill="var(--land)" d="M6 88l6-31h96l6 31H77v-8a17 17 0 0 0-34 0v8z"/>
      <path fill="var(--shade)" d="M42 88v-8a18 18 0 0 1 36 0v8h-7v-8a11 11 0 0 0-22 0v8z"/>
      <path stroke="var(--light)" stroke-width="3" stroke-linecap="round" d="M20 69h10m-6 10h10m53-10h13m-8 10h10"/>
      <path fill="var(--light)" d="M27 55V33h66v22zM34 30V14h52v16z"/>
      <path fill="var(--accent)" d="M28 55V33h6v22zM43 55V33h6v22zM71 55V33h6v22zM86 55V33h6v22z"/>
      <path fill="var(--shade)" d="M53 55V41h14v14zM7 53h106v7H7zM22 10q12 6 21-4h34q9 10 21 4l-9 10H31z"/>
      <path fill="var(--land)" d="M15 26q14 6 25-4h40q10 10 25 4l-9 11H24z"/>
      <rect x="50" y="24" width="20" height="9" rx="2" fill="var(--accent)"/>
      <path stroke="var(--paper)" stroke-width="2.5" stroke-linecap="round" d="M55 28h10M41 14h16"/>
    """,
    # 新竹內灣吊橋
    "hsinchu-county": """
      <path fill="none" stroke="var(--shade)" stroke-width="3.5" stroke-linejoin="round" d="M3 74L26 15Q60 70 94 15l23 59"/>
      <path stroke="var(--land)" stroke-width="2.5" d="M37 30v38m11-29v31m12-28v29m12-32v31m11-40v38"/>
      <path fill="var(--light)" d="M13 88V11q0-4 4-4h16q4 0 4 4v77h-7V22H20v66zM83 88V11q0-4 4-4h16q4 0 4 4v77h-7V22H90v66z"/>
      <path fill="var(--land)" d="M13 88V11h7v77zM30 88V11h7v77zM83 88V11h7v77zM100 88V11h7v77z"/>
      <path fill="var(--shade)" d="M13 20h24v5H13zM83 20h24v5H83zM9 88v-9h32v9zM79 88v-9h32v9z"/>
      <path fill="var(--accent)" d="M10 13V8l15-5 15 5v5zM80 13V8l15-5 15 5v5z"/>
      <path fill="none" stroke="var(--accent)" stroke-width="4" d="M2 54Q60 66 118 54"/>
      <path stroke="var(--accent)" stroke-width="3" d="M9 56v11m16-9v12m18-11v12m17-11v12m17-13v12m18-13v12m16-14v11"/>
      <path fill="var(--shade)" d="M2 64q58 12 116 0v7Q60 83 2 71z"/>
    """,
    # 宜蘭龜山島與浪花
    "yilan": """
      <path fill="var(--land)" d="M3 70Q15 61 20 48 33 15 51 17q13 0 23 25 7 17 12 15l8-8q8-8 16 4l7 17z"/>
      <path fill="var(--light)" d="M5 69q11-9 15-21Q33 15 51 17q-10 8-14 23T17 69z"/>
      <path fill="var(--shade)" d="M51 17q13 0 23 25 7 17 12 15l8-8q8-8 16 4-11-3-12 3l-6 14H74q-16-13-16-32z"/>
      <path fill="var(--land)" d="M37 66q7-16 12-22 2 18 13 24z"/>
      <path fill="var(--light)" d="M2 67q15-7 29 0t29 0 29 0 29 0v21H2z"/>
      <path fill="var(--shade)" d="M2 80q12 3 21-5 11-8 18 1-10-3-10 5 9 5 27 0t30 0q15 4 30-5v12H2z"/>
      <path stroke="var(--paper)" stroke-width="3" stroke-linecap="round" d="M44 74h11m30-1h13"/>
      <path fill="var(--accent)" d="M98 40q-3-11 6-16 7-3 11 4-13-1-17 12z"/>
      <circle cx="93" cy="21" r="3" fill="var(--light)"/>
      <circle cx="101" cy="13" r="4" fill="var(--light)"/>
    """,
}

"""East coast and offshore island landmarks, drawn in a 120 × 88 viewport."""

SCENES = {
    # 花蓮・清水斷崖
    "hualien": """
    <path fill="var(--light)" d="M11 77Q48 53 106 60Q115 61 109 66L96 70Q120 72 114 80Q108 88 71 88H20Z"/>
    <path fill="var(--land)" d="M16 78L21 31 32 19 40 20 49 7Q52 3 56 7L66 20 71 38 81 45 85 55 95 63Q88 68 73 68L67 76Z"/>
    <path fill="var(--shade)" d="M53 9L61 23 60 37 68 55 64 58 72 67 61 77 41 81 44 52 51 41Z"/>
    <path fill="var(--light)" d="M55 16L65 26 69 42 78 49 83 61 74 57 64 44Z"/>
    <path fill="var(--land)" d="M5 85L9 55 17 43 23 19 32 10Q35 7 38 12L46 25 43 43 51 59 54 72 68 81Q56 88 29 88H9Q5 88 5 85Z"/>
    <path fill="var(--shade)" d="M35 13L45 26 42 43 50 59 54 73 66 81 39 85 32 73 35 52 30 42Z"/>
    <path fill="var(--light)" d="M29 21L26 43 15 57 20 43 23 28ZM26 51L23 69 13 77 16 62Z"/>
    <path fill="var(--paper)" d="M34 79V68a7 7 0 0 1 14 0v7l9 3-4 4Z"/>
    <path fill="var(--shade)" d="M37 78V68a4 4 0 0 1 8 0v8Z"/>
    <path fill="none" stroke="var(--paper)" stroke-width="3" stroke-linecap="round" d="M98 66Q92 70 80 70T70 75M76 81Q88 82 95 78"/>
    <path fill="var(--accent)" d="M91 50H110L106 55H96Z"/>
    <path fill="var(--paper)" stroke="var(--land)" stroke-width="1.5" stroke-linejoin="round" d="M101 47H92L101 34Z"/>
    """,
    # 臺東・鹿野高台熱氣球
    "taitung": """
    <g stroke="var(--shade)" stroke-width="2.5" fill="none">
      <path d="M36 62L40 78H50L54 62M90 48L93 58H99L102 48"/>
    </g>
    <path fill="var(--shade)" d="M36 76H54L52 86Q52 88 49 88H41Q38 88 38 86Z"/>
    <path fill="var(--accent)" d="M36 76H54V80H36Z"/>
    <path fill="var(--land)" d="M45 3C24 3 12 15 12 32S29 57 35 68H55C61 57 78 49 78 32S66 3 45 3Z"/>
    <path fill="var(--paper)" d="M45 3C31 3 24 16 24 31S35 56 40 68H50C55 56 66 46 66 31S59 3 45 3Z"/>
    <path fill="var(--accent)" d="M45 3C34 6 33 27 36 41L43 68H47L54 41C57 27 56 6 45 3Z"/>
    <path fill="var(--shade)" d="M31 62Q45 65 59 62L55 69H35Z"/>
    <path fill="var(--accent)" d="M96 16C85 16 80 23 80 31S88 44 91 51H101C104 44 112 39 112 31S107 16 96 16Z"/>
    <path fill="var(--paper)" d="M96 16C86 21 88 35 94 51H98C104 35 106 21 96 16Z"/>
    <path fill="var(--shade)" d="M90 48H102L101 52H91ZM91 56H101L100 62H92Z"/>
    """,
    # 澎湖・七美雙心石滬
    "penghu": """
    <path fill="var(--light)" d="M4 54Q9 39 31 36Q44 9 72 9Q98 8 109 22T109 51Q118 65 103 76Q87 88 50 88Q20 88 9 76Q0 68 4 54Z"/>
    <g fill="var(--land)" stroke="var(--shade)" stroke-width="3" stroke-linejoin="round">
      <path d="M56 51C48 43 33 36 39 23C44 13 59 13 67 23C80 5 102 12 100 26C98 39 73 45 56 51Z"/>
      <path d="M40 80C31 71 10 65 15 52C19 41 36 39 44 49C57 35 79 42 77 54C75 66 56 69 40 80Z"/>
    </g>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path stroke="var(--paper)" stroke-width="4" d="M56 48C48 40 33 33 39 20C44 10 59 10 67 20C80 2 102 9 100 23C98 36 73 42 56 48ZM40 77C31 68 10 62 15 49C19 38 36 36 44 46C57 32 79 39 77 51C75 63 56 66 40 77Z"/>
      <path stroke="var(--shade)" stroke-width="3.5" d="M40 79Q70 76 92 63Q103 55 97 51Q91 47 88 54"/>
      <path stroke="var(--paper)" stroke-width="3" d="M40 77Q70 74 92 61Q103 53 97 49Q91 45 88 52M55 28Q60 31 66 28Q71 31 76 28M28 55Q34 58 39 55Q44 58 49 55M82 75Q88 78 94 75"/>
      <path stroke="var(--accent)" stroke-width="4" d="M12 31Q17 21 25 23Q29 24 26 28M102 8L107 5"/>
    </g>
    """,
    # 金門・燕尾脊閩南古厝與風獅爺
    "kinmen": """
    <path fill="var(--land)" d="M8 46H91V88H8Z"/>
    <path fill="var(--paper)" d="M12 51H26V84H12ZM31 51H67V84H31ZM72 51H87V84H72Z"/>
    <path fill="var(--shade)" d="M16 60H23V72H16ZM38 61Q49 54 60 61V84H38ZM74 60H81V72H74Z"/>
    <path fill="var(--accent)" d="M47 58H51V84H47ZM41 50H57V56H41Z"/>
    <path fill="var(--shade)" d="M6 45H94V53H6ZM3 83H94V88H3Z"/>
    <path fill="var(--accent)" d="M8 16Q19 28 32 28H66Q79 28 90 16L78 36Q85 45 96 48H2Q13 45 20 36Z"/>
    <path fill="none" stroke="var(--shade)" stroke-width="4" stroke-linecap="round" d="M6 13Q18 29 32 29H66Q80 29 92 13M13 10Q20 22 31 23M85 10Q78 22 67 23"/>
    <path fill="none" stroke="var(--paper)" stroke-width="3" stroke-linecap="round" d="M29 36L24 42M42 36L40 42M56 36L58 42M69 36L74 42"/>
    <path fill="var(--shade)" d="M79 85V80L83 78V61Q72 53 78 41Q73 29 86 34Q96 27 106 34Q119 29 114 41Q120 53 109 61V78L113 80V85Z"/>
    <path fill="var(--light)" d="M86 79V58H106V79H99V72H93V79Z"/>
    <path fill="var(--accent)" d="M83 56H109L111 75 102 70 96 68 83 63Z"/>
    <rect x="81" y="36" width="30" height="23" rx="10" fill="var(--paper)"/>
    <path fill="var(--shade)" d="M85 42Q91 41 93 46H86ZM107 42Q101 41 99 46H106ZM87 50Q96 47 105 50Q102 57 96 57T87 50ZM76 82H116V88H76Z"/>
    <circle cx="96" cy="39" r="2.5" fill="var(--accent)"/>
    """,
    # 連江・東引燈塔與岩岸
    "lienchiang": """
    <path fill="var(--land)" d="M5 88L13 73 27 68 37 58 74 58 88 67 99 70 115 88Z"/>
    <path fill="var(--shade)" d="M29 88L42 70 55 73 65 63 82 69 76 77 89 88ZM85 77L96 73 108 88H95Z"/>
    <path fill="var(--light)" d="M14 82L21 74 33 70 24 81ZM43 84L52 75 61 80 55 86ZM71 70L81 70 76 75Z"/>
    <path fill="var(--paper)" stroke="var(--shade)" stroke-width="2.5" stroke-linejoin="round" d="M41 29H65L69 62H37Z"/>
    <path fill="var(--light)" d="M57 30H64L67 61H60Z"/>
    <path fill="var(--shade)" d="M34 60H72V65H34ZM48 60V52a5 5 0 0 1 10 0v8ZM50 36H56V42H50Z"/>
    <path fill="var(--accent)" stroke="var(--shade)" stroke-width="2" d="M43 16H63V29H43Z"/>
    <path fill="none" stroke="var(--shade)" stroke-width="2.5" stroke-linecap="round" d="M53 4V11M53 17V29M35 30V23H71V30"/>
    <path fill="var(--shade)" d="M39 17Q40 8 53 7Q66 8 67 17ZM32 28H74L69 33H37Z"/>
    <circle cx="53" cy="5" r="3" fill="var(--shade)"/>
    <path fill="var(--paper)" stroke="var(--shade)" stroke-width="2" d="M70 50H91V66H70Z"/>
    <path fill="var(--accent)" d="M66 51L74 43H87L96 51Z"/>
    <path fill="var(--shade)" d="M75 56H80V66H75ZM84 56H88V61H84Z"/>
    <path fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" d="M20 14L29 17M18 24L29 23M77 17L86 14M77 23L88 24"/>
    """,
}

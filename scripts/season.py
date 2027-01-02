"""Holiday links for the lookup, timetable and guide pages."""
def link(slug="", up=""):
    title = {
        "": "2027 春節垃圾車時間與停收日",
        "new-taipei": "2027 新北春節收運時間與定點地圖",
        "taichung": "2027 台中春節定時定點收運",
    }.get(slug)
    if not title:
        return ""
    anchor = slug or "taipei"
    return f"""<a class="spring-link" href="{up}spring-2027/#{anchor}" data-nosnippet hidden>
    <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4m8-4v4M3 10h18m-12 5h6"/></svg>
    <span data-i18n>{title}</span>
    <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></a>"""

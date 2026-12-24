#!/usr/bin/env python3
"""Build-time sync of canonical shared footer, Sisyphus 404, Terms, and Privacy from sipyourdrink-ltd/legal."""
from __future__ import annotations

import html
import json
import os
import re
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SNAPSHOT = ROOT / "site" / "shared-legal.json"
REF = os.environ.get("LEGAL_REF", "13da0a057f77898eded9b37979405daff68fa3dc")
if not re.fullmatch(r"[0-9a-f]{40}", REF):
    raise ValueError(f"LEGAL_REF must be a 40-char lowercase hex commit SHA, got {REF!r}")
BASE = f"https://raw.githubusercontent.com/sipyourdrink-ltd/legal/{REF}/v1"

FOOTER_LINK_LABELS = {
    "en": {"terms": "Terms", "privacy": "Privacy", "notFound": "404"},
    "ru": {"terms": "Условия", "privacy": "Политика конфиденциальности", "notFound": "404"},
    "he": {"terms": "תנאי שימוש", "privacy": "מדיניות פרטיות", "notFound": "404"},
}


def fetch_json(name: str) -> dict:
    req = urllib.request.Request(f"{BASE}/{name}", headers={"User-Agent": "sipyourdrink-sync-legal/1.0"})
    with urllib.request.urlopen(req, timeout=8) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fmt_text(raw: str) -> str:
    esc = html.escape(raw, quote=True)
    return re.sub(
        r"hello@glyphshift\.app",
        '<a href="mailto:hello@glyphshift.app">hello@glyphshift.app</a>',
        esc,
    )


def with_brand(title: str, brand: str = "GlyphShift") -> str:
    clean = title.strip()
    if brand.lower() in clean.lower():
        return clean
    return f"{clean} — {brand}"


def render_404_html(not_found: dict, site_title: str) -> str:
    art = not_found["art"]
    en = not_found["locales"]["en"]
    esc_site = html.escape(site_title, quote=True)
    esc_vb = html.escape(str(art["viewBox"]), quote=True)
    esc_serpent = html.escape(str(art["serpent"]), quote=True)
    esc_head = html.escape(str(art["head"]), quote=True)
    esc_boulder = html.escape(str(art["boulder"]), quote=True)
    esc_facets = html.escape(str(art["facets"]), quote=True)
    esc_figure = html.escape(str(art["figure"]), quote=True)
    cx = html.escape(str(art["headCircle"]["cx"]), quote=True)
    cy = html.escape(str(art["headCircle"]["cy"]), quote=True)
    r = html.escape(str(art["headCircle"]["r"]), quote=True)
    return f"""<!doctype html>
<html lang="en" data-product="glyphshift">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="robots" content="noindex, nofollow">
<title>{html.escape(en["title"])} — {esc_site}</title>
<link rel="icon" href="/assets/spines/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/spines/tokens.css">
<link rel="stylesheet" href="/assets/spines/fonts.css">
<style>
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; min-height: 100svh; display: grid; place-items: center; padding: 2rem 1.25rem; background: var(--syd-page); color: var(--syd-ink); font: var(--syd-size-body)/var(--syd-leading-text) var(--syd-font-sans); text-align: center; }}
  main {{ max-width: 32rem; }}
  svg {{ width: 152px; height: 152px; display: block; margin: 0 auto 1.5rem; }}
  h1 {{ font-family: var(--syd-font-serif); font-size: 1.55rem; font-weight: 500; line-height: 1.28; margin: 0 0 1.25rem; }}
  h1 span {{ font-style: italic; color: var(--syd-muted); }}
  a {{ color: var(--syd-accent-text); text-underline-offset: .18em; }}
</style>
</head>
<body>
<main>
  <svg viewBox="{esc_vb}" fill="none" aria-hidden="true" focusable="false">
    <path d="{esc_serpent}" fill="currentColor" fill-rule="evenodd"/>
    <path d="{esc_head}" fill="currentColor" fill-rule="evenodd"/>
    <path d="{esc_boulder}" fill="currentColor" fill-opacity="0.07" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round"/>
    <path d="{esc_facets}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="{esc_figure}" fill="currentColor"/>
    <circle cx="{cx}" cy="{cy}" r="{r}" fill="currentColor"/>
  </svg>
  <h1>{html.escape(en["statement"])} <span>{html.escape(en["question"])}</span></h1>
  <p><a href="/">{html.escape(en["home"])}</a></p>
</main>
</body>
</html>
"""


def render_legal_page(doc: dict, footer: dict, slug: str) -> str:
    en_loc = doc["locales"]["en"]
    updated_at = html.escape(doc["updatedAt"], quote=True)
    articles = []
    footer_locs = []
    for idx, code in enumerate(["en", "ru", "he"]):
        loc = doc["locales"][code]
        hidden_attr = "" if idx == 0 else " hidden"
        dir_attr = ' dir="rtl"' if (loc.get("dir") == "rtl" or code == "he") else ""
        sec_blocks = []
        for sec in loc["sections"]:
            sec_id = f'{code}-{sec["id"]}'
            parts = [f'    <h2 id="{html.escape(sec_id, quote=True)}">{html.escape(sec["heading"])}</h2>']
            for p in sec.get("paragraphs", []):
                parts.append(f"    <p>{fmt_text(p)}</p>")
            bullets = sec.get("bullets") or []
            if bullets:
                items = "\n".join(f"      <li>{fmt_text(b)}</li>" for b in bullets)
                parts.append(f"    <ul>\n{items}\n    </ul>")
            sec_blocks.append("\n".join(parts))
        body_html = "\n\n".join(sec_blocks)
        full_title = with_brand(loc["title"])
        articles.append(
            f"""  <article class="doc" lang="{code}"{dir_attr}{hidden_attr}>
    <h1>{html.escape(full_title)}</h1>
    <p class="updated"><time datetime="{updated_at}">{html.escape(loc["updatedLabel"])}</time></p>

{body_html}
  </article>"""
        )
        credit = footer["credit"]["locales"][code]
        lbl = FOOTER_LINK_LABELS[code]
        footer_locs.append(
            f"""    <div class="footer-loc" lang="{code}"{dir_attr}{hidden_attr}>
      <p>{html.escape(credit["prefix"])} <a href="{html.escape(footer["credit"]["href"], quote=True)}" target="_blank" rel="noopener noreferrer">{html.escape(footer["credit"]["label"])}</a>. {html.escape(credit["suffix"])}</p>
      <p><a href="/terms">{html.escape(lbl["terms"])}</a> · <a href="/privacy">{html.escape(lbl["privacy"])}</a> · <a href="/404">{html.escape(lbl["notFound"])}</a> · <a href="mailto:hello@glyphshift.app">hello@glyphshift.app</a></p>
    </div>"""
        )

    articles_joined = "\n\n".join(articles)
    footers_joined = "\n".join(footer_locs)
    en_title = with_brand(en_loc["title"])
    esc_slug = html.escape(slug, quote=True)
    return f"""<!doctype html>
<html lang="en" data-product="glyphshift">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>{html.escape(en_title)}</title>
<meta name="description" content="{html.escape(en_loc["summary"], quote=True)}">
<link rel="canonical" href="https://glyphshift.app/{esc_slug}">
<meta name="robots" content="noindex">
<link rel="icon" href="/assets/spines/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/spines/tokens.css">
<link rel="stylesheet" href="/assets/spines/fonts.css">
<style>
:root {{
  --bg: var(--syd-page);
  --surface: var(--syd-surface);
  --ink: var(--syd-ink);
  --ink-2: var(--syd-muted);
  --line: var(--syd-rule);
  --accent: var(--syd-accent-text);
  --focus: var(--syd-focus);
}}
* {{ box-sizing: border-box; }}
body {{ margin: 0; background: var(--bg); color: var(--ink); font: var(--syd-size-body)/var(--syd-leading-text) var(--syd-font-sans); }}
a {{ color: var(--accent); text-underline-offset: .18em; }}
:focus-visible {{ outline: 3px solid var(--focus); outline-offset: 2px; }}
.wrap {{ max-width: 68ch; margin-inline: auto; padding: 32px 20px 64px; }}
.bar {{ display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 24px; }}
.back {{ color: var(--ink-2); text-decoration: none; }}
.back:hover {{ text-decoration: underline; }}
.langs {{ display: flex; gap: 8px; font-size: 13px; }}
.langs button {{ background: none; border: 1px solid var(--line); border-radius: 4px; padding: 3px 8px; font: inherit; color: var(--ink-2); cursor: pointer; }}
.langs button[aria-pressed="true"] {{ color: var(--ink); border-color: var(--ink-2); font-weight: 600; }}
h1 {{ font-family: var(--syd-font-serif); font-size: var(--syd-size-header-line); line-height: 1.15; letter-spacing: -.02em; margin: 0 0 6px; }}
.updated {{ color: var(--ink-2); margin: 0 0 28px; font-size: 14px; }}
h2 {{ font-family: var(--syd-font-serif); font-size: var(--syd-size-proof-long); margin: 32px 0 10px; }}
ul {{ padding-inline-start: 1.2em; }}
li {{ margin: 4px 0; }}
footer {{ margin-top: 48px; padding-top: 18px; border-top: 1px solid var(--line); color: var(--ink-2); font-size: 13px; }}
</style>
</head>
<body>
<div class="wrap">
  <header class="bar" dir="ltr">
    <a class="back" href="/"><svg width="13" height="13" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" focusable="false" style="display:inline-block;vertical-align:-0.14em;margin-right:4px"><path d="M224,128a8,8,0,0,1-8,8H59.31l58.35,58.34a8,8,0,0,1-11.32,11.32l-72-72a8,8,0,0,1,0-11.32l72-72a8,8,0,0,1,11.32,11.32L59.31,120H216A8,8,0,0,1,224,128Z"/></svg>GlyphShift</a>
    <div class="langs" role="group" aria-label="Language">
      <button type="button" data-lang="en" aria-pressed="true">English</button>
      <button type="button" data-lang="ru" aria-pressed="false">Русский</button>
      <button type="button" data-lang="he" aria-pressed="false">עברית</button>
    </div>
  </header>
  <main>
{articles_joined}
  </main>
  <footer>
{footers_joined}
  </footer>
</div>
<script>
(function () {{
  var LANGS = ["en", "ru", "he"];
  var root = document.documentElement;
  function initialLang() {{
    var q = new URLSearchParams(location.search).get("lang");
    if (LANGS.indexOf(q) !== -1) return q;
    try {{ var s = localStorage.getItem("lang"); if (LANGS.indexOf(s) !== -1) return s; }} catch (e) {{}}
    var n = (navigator.language || "en").slice(0, 2).toLowerCase();
    if (n === "iw") n = "he";
    return LANGS.indexOf(n) !== -1 ? n : "en";
  }}
  function syncHashAnchor(lang) {{
    var raw = (location.hash || "").slice(1);
    if (!raw) return;
    var base = raw.replace(/^(en|ru|he)-/, "");
    var target = document.getElementById(lang + "-" + base);
    if (target) target.scrollIntoView();
  }}
  function apply(lang, save) {{
    root.lang = lang;
    if (lang === "he") root.dir = "rtl"; else root.removeAttribute("dir");
    document.querySelectorAll(".doc, .footer-loc").forEach(function (el) {{ el.hidden = el.getAttribute("lang") !== lang; }});
    document.querySelectorAll(".langs button").forEach(function (b) {{ b.setAttribute("aria-pressed", String(b.dataset.lang === lang)); }});
    var h = document.querySelector(".doc:not([hidden]) h1");
    if (h) document.title = h.textContent;
    if (save) {{ try {{ localStorage.setItem("lang", lang); }} catch (e) {{}} }}
    syncHashAnchor(lang);
  }}
  document.querySelectorAll(".langs button").forEach(function (b) {{
    b.addEventListener("click", function () {{ apply(b.dataset.lang, true); }});
  }});
  window.addEventListener("hashchange", function () {{ syncHashAnchor(root.lang || "en"); }});
  apply(initialLang(), false);
}})();
</script>
</body>
</html>
"""


def main() -> None:
    if os.environ.get("SYNC_LEGAL") == "1" or not SNAPSHOT.exists():
        try:
            footer = fetch_json("footer.json")
            not_found = fetch_json("not-found.json")
            terms = fetch_json("legal/glyphshift.app/terms.json")
            privacy = fetch_json("legal/glyphshift.app/privacy.json")
            data = {
                "source": "sipyourdrink-ltd/legal",
                "ref": REF,
                "footer": footer,
                "notFound": not_found,
                "terms": terms,
                "privacy": privacy,
            }
            SNAPSHOT.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
            print(f"sync_legal: updated site/shared-legal.json from {REF[:8]}")
        except Exception as exc:
            if not SNAPSHOT.exists():
                raise
            print(f"sync_legal: fetch failed ({exc}); using committed snapshot")
    data = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
    html_404 = render_404_html(data["notFound"], "GlyphShift")
    (ROOT / "site" / "404.html").write_text(html_404, encoding="utf-8")
    d404 = ROOT / "site" / "404"
    d404.mkdir(parents=True, exist_ok=True)
    (d404 / "index.html").write_text(html_404, encoding="utf-8")

    for slug, key in [("terms", "terms"), ("privacy", "privacy")]:
        page_html = render_legal_page(data[key], data["footer"], slug)
        (ROOT / "site" / f"{slug}.html").write_text(page_html, encoding="utf-8")
        d = ROOT / "site" / slug
        d.mkdir(parents=True, exist_ok=True)
        (d / "index.html").write_text(page_html, encoding="utf-8")


if __name__ == "__main__":
    main()

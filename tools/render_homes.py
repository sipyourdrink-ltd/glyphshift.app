"""Create static entry points from the reviewed Russian page and its five dictionaries."""
import re
import sys
from html import escape
from check_i18n import PAGE, LANGS, translations_of

ORIGIN = "https://glyphshift.app/"
TAG = re.compile(r'<[a-z0-9]+ [^<>]*?data-key="([\w-]+)"[^>]*>([^<]*)')


def render(source, locale, strings):
    def localize(match):
        key, text = match.groups()
        opening = match[0].split(">")[0]
        attr = re.search('data-attr="([a-z-]+)"', opening)
        value = escape(strings[key])
        if attr:
            name = attr[1]
            opening, count = re.subn(f' {name}="[^"]*"', lambda _: f' {name}="{value}"', opening)
            if count != 1:
                raise ValueError(key)
            return opening + ">" + text
        return opening + ">" + value

    before, script = source.split("const translations = ", 1)
    before = TAG.sub(localize, before)
    direction = ' dir="rtl"' if locale == "he" else ""
    before = before.replace('<html lang="ru"', f'<html lang="{locale}"{direction}')
    before = before.replace(' data-lang="ru" aria-current="page"', ' data-lang="ru"')
    before = before.replace(f'data-lang="{locale}"', f'data-lang="{locale}" aria-current="page"')
    canonical = ORIGIN + locale.lower() + "/"
    before = before.replace(f'rel="canonical" href="{ORIGIN}"', f'rel="canonical" href="{canonical}"')
    before = before.replace(f'property="og:url" content="{ORIGIN}"', f'property="og:url" content="{canonical}"')
    title = escape(strings["title"])
    desc = escape(strings["lead"])
    before = before.replace(re.search(r"<title>([^<]+)</title>", before)[1], title)
    before = before.replace(re.search(r'<meta name="description" content="([^"]+)"', before)[1], desc)
    before = re.sub(r'((?:property="og|name="twitter):image:alt" content=")[^"]*"', lambda m: m[1] + title + '"', before)
    return before + "const translations = " + script


if __name__ == "__main__":
    source = PAGE.read_text(encoding="utf-8")
    table = translations_of(source)
    for locale in LANGS[1:]:
        output = PAGE.parent / locale.lower() / PAGE.name
        content = render(source, locale, table[locale])
        if "--check" in sys.argv:
            if not output.exists() or output.read_text(encoding="utf-8") != content:
                sys.exit(f"Regenerate {output} with python3 tools/render_homes.py")
        else:
            output.parent.mkdir(exist_ok=True)
            output.write_text(content, encoding="utf-8")

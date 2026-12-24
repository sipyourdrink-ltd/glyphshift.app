"""Translation guard for site/index.html.

Every key of the page's `translations` object must exist, non-empty, in ru, en
he, zh-Hans and hi, and every key the page uses -- data-key="...", t("...") and
showStatus(kind, "...") -- must be defined. Prints the problems and exits 1,
or prints a one-line summary and exits 0.

    python3 tools/check_i18n.py [path/to/index.html]
"""

from __future__ import annotations

import json
import re
import sys
from collections.abc import Iterator
from pathlib import Path

LANGS = ("ru", "en", "he", "zh-Hans", "hi")
PAGE = Path(__file__).resolve().parent.parent / "site" / "index.html"

_KEY = r"[A-Za-z0-9_-]+"
_USES = (
    re.compile(rf'data-key="({_KEY})"'),
    re.compile(rf'\bt\(\s*"({_KEY})"\s*\)'),
    re.compile(rf'\bshowStatus\([^,()]*,\s*"({_KEY})"'),
)
# One token of a JS object literal: a double-quoted string (escapes kept), a bare key, or { } : ,
_TOKEN = re.compile(r'\s*(?:(?P<str>"(?:[^"\\\n]|\\.)*")|(?P<id>[A-Za-z_$][\w$]*)|(?P<punct>[{}:,]))')


def _tokens(text: str, pos: int) -> Iterator[tuple[str, str]]:
    """Tokens from text[pos:], matched lazily so the script after the object is never read."""
    while True:
        match = _TOKEN.match(text, pos)
        if match is None:
            raise ValueError(f"unexpected text at offset {pos}: {text[pos:pos + 20]!r}")
        pos = match.end()
        kind = match.lastgroup or ""
        yield kind, match.group(kind)


def _parse(tokens: Iterator[tuple[str, str]]) -> object:
    """A string, or an object with string or bare keys. Braces inside strings are data."""
    kind, value = next(tokens)
    if kind == "str":
        return json.loads(value)
    if value != "{":
        raise ValueError(f"expected a string or an object, got {value!r}")
    obj: dict[str, object] = {}
    kind, value = next(tokens)
    while value != "}":
        if kind not in ("str", "id"):
            raise ValueError(f"expected a key, got {value!r}")
        key = json.loads(value) if kind == "str" else value
        if next(tokens)[1] != ":":
            raise ValueError(f"expected ':' after key {key!r}")
        obj[key] = _parse(tokens)
        kind, value = next(tokens)
        if value == ",":
            kind, value = next(tokens)
        elif value != "}":
            raise ValueError(f"expected ',' or '}}' after key {key!r}")
    return obj


def translations_of(html: str) -> dict[str, dict[str, object]]:
    match = re.search(r"\btranslations\s*=\s*(?=\{)", html)
    if match is None:
        raise ValueError("no `translations = {...}` object in the page")
    table = _parse(_tokens(html, match.end()))
    if not isinstance(table, dict) or not all(isinstance(v, dict) for v in table.values()):
        raise ValueError("translations must map each language to an object of strings")
    return table


def check(html: str) -> list[str]:
    try:
        table = translations_of(html)
    except (ValueError, StopIteration) as exc:
        return [f"cannot read translations: {exc}"]
    problems = [f"language {lang} is missing from translations" for lang in LANGS if lang not in table]
    defined = {key for strings in table.values() for key in strings}
    for key in sorted(defined):
        for lang in LANGS:
            if lang not in table:
                continue
            if key not in table[lang]:
                problems.append(f"key {key!r} is missing in {lang}")
            elif not str(table[lang][key]).strip():
                problems.append(f"key {key!r} is empty in {lang}")
    used = {key for pattern in _USES for key in pattern.findall(html)}
    problems += [f"key {key!r} is used by the page but not defined" for key in sorted(used - defined)]
    return problems


def main(argv: list[str] | None = None) -> int:
    path = Path(argv[0]) if argv else PAGE
    html = path.read_text(encoding="utf-8")
    problems = check(html)
    for problem in problems:
        print(problem)
    if problems:
        return 1
    print(f"ok: {len(translations_of(html)['ru'])} keys x {len(LANGS)} languages")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

"""Contract for tools/check_i18n.py: every translation key exists, non-empty, in ru, en and he,
and every key the page uses (data-key, t("..."), showStatus(kind, "...")) is defined."""
import io
import pathlib
import sys
import unittest
from contextlib import redirect_stdout

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import check_i18n  # noqa: E402

PAGE = '''<!doctype html><html><body>
<h1 data-key="h1">x</h1>
<input id="email" data-key="email-label" data-attr="aria-label">
<script>
const translations = {
  ru: {
    title: "Т",
    h1: "Заголовок {x} \\"q\\"",
    "email-label": "Почта",
    sending: "Отправка",
    "counter-text": "человек"
  },
  en: {
    title: "T",
    h1: "Heading",
    "email-label": "Email",
    sending: "Sending",
    "counter-text": "people"
  },
  "zh-Hans": {"title":"标题","h1":"标题","email-label":"邮件","sending":"发送","counter-text":"人"},
  hi: {"title":"शीर्षक","h1":"शीर्षक","email-label":"ईमेल","sending":"भेजना","counter-text":"लोग"},
  he: {
    title: "ט",
    h1: "כותרת",
    "email-label": "אימייל",
    sending: "שולח",
    "counter-text": "אנשים"
  }
};
const lang = new URLSearchParams(location.search).get("lang");
const nav = (navigator.language || "ru").split("-")[0];
document.title = t("title");
counter.textContent = n + " " + t("counter-text");
showStatus("", "sending");
</script></body></html>'''


class CheckI18n(unittest.TestCase):
    def test_static_entrypoints(self):
        import render_homes
        source = check_i18n.PAGE.read_text(encoding="utf-8")
        table = check_i18n.translations_of(source)
        for lang in check_i18n.LANGS[1:]:
            target = check_i18n.PAGE.parent / lang.lower() / "index.html"
            html = target.read_text(encoding="utf-8")
            self.assertEqual(html, render_homes.render(source, lang, table[lang]))
            self.assertIn(f'<html lang="{lang}"', html)
            self.assertIn(f'rel="canonical" href="https://glyphshift.app/{lang.lower()}/"', html)
            self.assertIn(f'data-lang="{lang}" aria-current="page"', html)

    def test_fixture_is_clean(self):
        self.assertEqual(check_i18n.check(PAGE), [])

    def test_real_page_is_clean(self):
        page = (HERE.parent / "site" / "index.html").read_text(encoding="utf-8")
        self.assertEqual(check_i18n.check(page), [])

    def test_key_missing_in_one_language(self):
        page = PAGE.replace('    h1: "כותרת",\n', "")
        problems = check_i18n.check(page)
        self.assertTrue(any("h1" in p and "he" in p for p in problems), problems)

    def test_empty_value(self):
        page = PAGE.replace('sending: "Sending"', 'sending: ""')
        problems = check_i18n.check(page)
        self.assertTrue(any("sending" in p and "en" in p for p in problems), problems)

    def test_data_key_not_defined(self):
        page = PAGE.replace('<h1 data-key="h1">', '<h1 data-key="h1"><p data-key="lead">')
        problems = check_i18n.check(page)
        self.assertTrue(any("lead" in p for p in problems), problems)

    def test_t_call_key_not_defined(self):
        page = PAGE.replace('t("title")', 't("page-title")')
        problems = check_i18n.check(page)
        self.assertTrue(any("page-title" in p for p in problems), problems)

    def test_show_status_key_not_defined(self):
        page = PAGE.replace('showStatus("", "sending")', 'showStatus("bad", "error-message")')
        problems = check_i18n.check(page)
        self.assertTrue(any("error-message" in p for p in problems), problems)

    def test_get_and_split_are_not_t_calls(self):
        problems = check_i18n.check(PAGE)
        self.assertFalse(any(p for p in problems if '"lang"' in p or '"-"' in p), problems)

    def test_missing_language_block(self):
        start = PAGE.index("  he: {")
        end = PAGE.index("  }\n};") + len("  }\n")
        page = PAGE[:start].rstrip().rstrip(",") + "\n" + PAGE[end:]
        problems = check_i18n.check(page)
        self.assertTrue(any("he" in p for p in problems), problems)

    def test_main_exit_codes(self):
        bad = HERE / "_bad_page.html"
        good = HERE / "_good_page.html"
        try:
            bad.write_text(PAGE.replace('    h1: "כותרת",\n', ""), encoding="utf-8")
            good.write_text(PAGE, encoding="utf-8")
            out = io.StringIO()
            with redirect_stdout(out):
                self.assertEqual(check_i18n.main([str(bad)]), 1)
                self.assertEqual(check_i18n.main([str(good)]), 0)
            self.assertIn("h1", out.getvalue())
        finally:
            bad.unlink(missing_ok=True)
            good.unlink(missing_ok=True)


if __name__ == "__main__":
    unittest.main()

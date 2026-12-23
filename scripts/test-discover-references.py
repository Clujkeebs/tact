"""Run from the repository root with python3 scripts/test-discover-references.py."""
import runpy
import unittest
from pathlib import Path

module = runpy.run_path(str(Path(__file__).with_name('discover-references.py')))


class Discovery(unittest.TestCase):
    def test_isolation_and_overlap(self):
        def source(host, name, active=True):
            return ('ROR', active, 'https://' + host, name, 'FI', 'archive', 'test')

        rows = [source('www.new.org/', 'New Museum'), source('new.org', 'Another'),
                source('new.net', 'Same root'), source('other.fi', 'New-Museum'),
                source('another.gov', 'First'), source('known.com', 'First'), source('alias.org', 'Second'),
                source('museum.fi', 'Existing'), source('old.org', 'Inactive', False),
                source('127.0.0.1', 'Local'), source('site.org?query', 'Query'),
                source('site.org@private.com', 'Credentials'), source('co.uk', 'Suffix'),
                source('example.org/path', 'Path'), source('nested.site.org', 'Nested')]
        live = [dict(name='Existing', canonical='known.com', aliases=['alias.org'])]
        counts, pool = module['screen'](rows, live)
        self.assertEqual(pool, [('new.org', 'ROR', 'FI', 'archive', 'test')])
        self.assertEqual(counts['duplicate'], 3)
        self.assertEqual(counts['live_overlap'], 4)
        self.assertEqual(counts['inactive'], 1)
        self.assertEqual(counts['suffix'], 1)

    def test_style_review(self):
        shortlist = runpy.run_path(str(Path(__file__).with_name("reference-styles.py")))["shortlist"]
        paths = ["icons.css?theme=layout", "plugin.css", "cookie.css", "global.css",
                 "layout.css", "theme/style.css", "global.css", "base.css"]
        self.assertEqual(shortlist(paths), ["base.css", "global.css", "layout.css", "theme/style.css"])
        self.assertEqual(shortlist(reversed(paths)), shortlist(paths))
        self.assertEqual(shortlist([]), [])

    def test_changed_source(self):
        with self.assertRaisesRegex(ValueError, 'Source changed'):
            module['pinned'](Path(__file__), 'wrong', 10000)


if __name__ == '__main__':
    unittest.main()

from concurrent.futures import ThreadPoolExecutor
from email.utils import formatdate
from http.client import HTTPConnection
from pathlib import Path
from shutil import copyfile
from tempfile import TemporaryDirectory
import unittest

from scripts.preview import ROOT, StaleTheme, create_server, load_theme, save_theme


class PaletteTest(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.project = Path(folder.name)
        self.original = b':root[data-theme="custom"] { --morph-ink: #123456; }\n\n/* custom project styles */\n'
        (self.project / "theme.css").write_bytes(self.original)
        copyfile(ROOT / "palette.html", self.project / "palette.html")
        copyfile(ROOT / "typography.html", self.project / "typography.html")

    def save(self, **change):
        revision = load_theme(self.project)[3]["revision"]
        return save_theme(self.project, dict(revision=revision, **change))

    def test_accent_steps_and_independent_surface_roles(self):
        palette = load_theme(self.project)[2]
        self.assertNotIn("brand", palette["scales"])
        self.assertEqual(list(palette["scales"]["accent"]), [str(step) for step in range(6)])
        roles = palette["roles"]
        self.assertFalse(any("-brand-" in role for role in roles))
        surfaces = {role: shade for role, shade in roles.items() if "-accent_surface-" in role}
        self.assertEqual(surfaces, {f"--clr-background-accent_surface-{level}-rest": None for level in range(1, 4)})
        self.assertIn("--clr-background-accent-1-rest", roles)
        self.assertIn("--clr-background-accent-2-rest", roles)
        swatches = {f"{family}-{step}" for family, steps in palette["scales"].items() for step in steps}
        self.assertTrue(all(shade is None or shade in swatches for shade in palette["roles"].values()))

    def test_inverted_text_roles_preserve_saved_primary_color(self):
        roles = load_theme(self.project)[2]["roles"]
        self.assertEqual({name: shade for name, shade in roles.items() if name.startswith("--clr-foreground-inverted")},
                         {"--clr-foreground-inverted-1": "neutral-0", "--clr-foreground-inverted-2": "neutral-5"})
        sheet = self.project / "theme.css"
        sheet.write_text('/* morph-editor:start */\n:root[data-theme="custom"] {\n'
                         '  --morph-role-clr-foreground-inverted: var(--morph-swatch-neutral-2);\n'
                         '}\n/* morph-editor:end */\n')
        self.assertEqual(load_theme(self.project)[3]["roles"], {"--clr-foreground-inverted-1": "neutral-2"})
        state = self.save(role="--clr-foreground-inverted-2", shade="neutral-6")
        self.assertEqual(state["roles"], {"--clr-foreground-inverted-1": "neutral-2", "--clr-foreground-inverted-2": "neutral-6"})
        self.assertNotIn("--morph-role-clr-foreground-inverted:", sheet.read_text())

    def test_surface_assignments_migrate_on_save_without_restoring_retired_shades(self):
        sheet = self.project / "theme.css"
        sheet.write_text('/* morph-editor:start */\n:root[data-theme="custom"] {\n'
                         '  --morph-edit-brand-0: #AABBCC;\n'
                         '  --morph-edit-accent-5: #123456;\n'
                         '  --morph-role-clr-background-brand-1-rest: var(--morph-swatch-accent-6);\n'
                         '  --morph-role-clr-background-brand-2-rest: var(--morph-swatch-accent-1);\n'
                         '  --morph-role-clr-background-accent_surface-3-rest: var(--morph-swatch-info-5);\n'
                         '  --morph-role-clr-background-brand-3-rest: var(--morph-swatch-accent-3);\n'
                         '}\n/* morph-editor:end */\n')
        previous = load_theme(self.project)[3]
        self.assertEqual(previous["shades"], {"accent-5": "#123456"})
        self.assertEqual(previous["roles"], {"--clr-background-accent_surface-2-rest": "accent-1",
                                            "--clr-background-accent_surface-3-rest": "info-5"})
        state = self.save(role="--clr-background-accent_surface-1-rest", shade="accent-5")
        self.assertEqual(state["roles"], {**previous["roles"], "--clr-background-accent_surface-1-rest": "accent-5"})
        self.assertNotIn("clr-background-brand-", sheet.read_text())
        self.assertNotIn("--morph-edit-brand-", sheet.read_text())
        self.assertNotIn("accent-6", sheet.read_text())

    def test_shade_and_role_share_one_file_and_can_be_reset_independently(self):
        self.save(shade="info-5", hex="3aF")
        self.save(role="--clr-background-accent-1-rest", shade="info-5")
        text = (self.project / "theme.css").read_text()
        self.assertIn("--morph-edit-info-5: #33AAFF;", text)
        self.assertIn("--morph-role-clr-background-accent-1-rest: var(--morph-swatch-info-5);", text)
        state = self.save(shade="info-5", hex=None)
        self.assertEqual(state["roles"]["--clr-background-accent-1-rest"], "info-5")
        self.save(role="--clr-background-accent-1-rest", shade=None)
        self.assertEqual((self.project / "theme.css").read_bytes(), self.original)

    def test_reload_gets_the_saved_stylesheet_even_within_the_same_second(self):
        self.save(role="--clr-background-accent_surface-1-rest", shade="info-5")
        theme = self.project / "theme.css"
        same_second = formatdate(theme.stat().st_mtime, usegmt=True)
        with create_server(self.project, 0) as server, ThreadPoolExecutor(1) as pool:
            server.timeout = 3
            pool.submit(server.handle_request)
            client = HTTPConnection("127.0.0.1", server.server_port, timeout=3)
            self.addCleanup(client.close)
            client.request("GET", "/theme.css", headers={"If-Modified-Since": same_second})
            response = client.getresponse()
            self.assertEqual(response.status, 200)
            self.assertEqual(response.read(), theme.read_bytes())

    def test_typography_and_later_handwritten_css_survive_palette_changes(self):
        self.save(typography={"font-body": "Georgia, serif", "root-size": "112.5%"})
        sheet = self.project / "theme.css"
        sheet.write_text(sheet.read_text() + ".my-page { padding: 1rem; }\n")
        self.save(shade="neutral-2", hex="#ccbbee")
        self.assertTrue(sheet.read_text().endswith(".my-page { padding: 1rem; }\n"))
        self.assertEqual(load_theme(self.project)[3]["typography"]["font-body"], "Georgia, serif")

    def test_type_scale_saves_sizes_and_bindings_and_resets_them_independently(self):
        defaults = load_theme(self.project)[2]["type_tokens"]
        self.assertEqual(defaults["--type-display-size-mobile"], "var(--type-size-6)")
        self.assertEqual(defaults["--type-size-6"], "1.75rem")
        changed = {
            "--type-display-size-desktop": "var(--type-size-8)",
            "--type-display-size-tablet": "var(--type-size-7)",
            "--type-display-size-mobile": "var(--type-size-5)",
            "--type-display-leading-mobile": "1.5",
            "--type-display-weight": "600",
            "--type-display-tracking": "-.03em",
        }
        preserved = {"font-heading": "Georgia, serif", "--type-label-weight": "500"}
        self.save(shade="info-5", hex="#AABBCC")
        self.save(typography={**changed, **preserved})
        self.save(typography={"--type-size-8": "2.75rem"})
        state = self.save(role="--clr-background-accent-1-rest", shade="info-5")
        self.assertEqual(state["typography"], {**changed, **preserved, "--type-size-8": "2.75rem"})
        for token, value in {**changed, "--type-size-8": "2.75rem"}.items():
            self.assertIn(f"{token}: {value};", (self.project / "theme.css").read_text())
        self.assertEqual(self.save(typography={"--type-size-8": None})["typography"], {**changed, **preserved})
        self.save(typography={"--type-size-5": "1.625rem"})
        state = self.save(typography=dict.fromkeys(changed))
        self.assertEqual(state["typography"], {**preserved, "--type-size-5": "1.625rem"})
        self.assertEqual(state["shades"], {"info-5": "#AABBCC"})
        self.assertEqual(state["roles"], {"--clr-background-accent-1-rest": "info-5"})

    def test_existing_direct_sizes_can_be_kept_or_assigned_to_a_step(self):
        token = "--type-title-size-mobile"
        sheet = self.project / "theme.css"
        sheet.write_text('/* morph-editor:start */\n:root[data-theme="custom"] {\n'
                         f'  {token}: 1.375rem;\n'
                         '}\n/* morph-editor:end */\n')
        self.assertEqual(self.save(typography={"--type-size-5": "1.625rem"})["typography"][token], "1.375rem")
        stored = self.save(typography={token: "var(--type-size-4)"})
        self.assertEqual(stored["typography"][token], "var(--type-size-4)")

    def test_two_editors_cannot_overwrite_the_same_revision(self):
        revision = load_theme(self.project)[3]["revision"]
        def save_hex(hex_value):
            try:
                save_theme(self.project, {"revision": revision, "shade": "accent-5", "hex": hex_value})
            except StaleTheme:
                return False
            return True
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertCountEqual(pool.map(save_hex, ["#556677", "#334455"]), [True, False])
        self.assertIn(load_theme(self.project)[3]["shades"]["accent-5"], ["#556677", "#334455"])

    def test_invalid_values_leave_the_file_intact(self):
        for change in ({"shade": "neutral-23", "hex": "#fff"}, {"shade": "accent-0", "hex": "wrong"},
                       {"shade": "brand-0", "hex": "#fff"}, {"role": "--clr-background-accent_surface-1-rest", "shade": "accent-6"},
                       {"role": "--clr-background-brand-1-rest", "shade": "accent-0"},
                       {"role": "--unknown", "shade": "accent-0"}, {"typography": {"width": "0"}}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.save(**change)
        self.assertEqual((self.project / "theme.css").read_bytes(), self.original)

    def test_type_scale_rejects_unknown_tokens_invalid_units_and_css(self):
        bad_values = {
            "--type-unknown-size-mobile": "1rem",
            "--type-body-size-desktop": "0rem",
            "--type-body-size-mobile": "var(--type-size-10)",
            "--type-title-size-desktop": "var(--type-title-size-mobile)",
            "--type-size-3": "var(--type-size-2)",
            "--type-body-leading-desktop": "2px",
            "--type-body-weight": "1001",
            "--type-body-tracking": "0em; color: red",
        }
        for token, value in bad_values.items():
            with self.subTest(token=token), self.assertRaises(ValueError):
                self.save(typography={"--type-label-weight": "500", token: value})
        self.assertEqual((self.project / "theme.css").read_bytes(), self.original)

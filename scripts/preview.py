"""Serve a Morph project and persist local palette choices in its theme.css."""

import argparse
from contextlib import closing
from functools import partial
from hashlib import sha256
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import sqlite3
from tempfile import NamedTemporaryFile, gettempdir
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parents[1]
BEGIN = "/* morph-editor:start */"
END = "/* morph-editor:end */"
SELECTOR = ':root[data-theme="custom"]'
FONT = re.compile(r"""[\w "'.,-]{1,240}""")
SCALE = re.compile(r"\d{1,3}(?:\.\d+)?%")


class StaleTheme(Exception):
    pass


def palette_shades(palette):
    return {f"{family}-{step}" for family, steps in palette["scales"].items() for step in steps}


def load_theme(root):
    css = (root / "theme.css").read_bytes().decode("utf-8")
    page = (root / "palette.html").read_text(encoding="utf-8")
    manifest = re.search(r'<script id="palette-data" type="application/json">(.*?)</script>', page, re.S)
    if not manifest:
        raise ValueError("Не найдены шкалы палитры. Выполните npm run build.")
    palette = json.loads(manifest[1])
    revision = sha256((manifest[1] + "\0" + css).encode()).hexdigest()
    state = {"revision": revision, "shades": {}, "roles": {}, "typography": {}}
    if BEGIN not in css and END not in css:
        return css, "", palette, state
    if css.count(BEGIN) != 1 or css.count(END) != 1:
        raise ValueError("Проверьте границы блока morph-editor в theme.css.")
    before, block = css.split(BEGIN)
    block, after = block.split(END, 1)
    match = re.fullmatch(re.escape(SELECTOR) + r"\s*\{([^{}]*)\}", block.strip(), re.S)
    if not match:
        raise ValueError("Проверьте блок morph-editor в theme.css.")
    shades = palette_shades(palette)
    for line in match[1].strip().splitlines():
        prop, sep, value = line.strip().removesuffix(";").partition(":")
        value = value.strip()
        if sep and prop.startswith("--morph-edit-") and re.fullmatch(r"#[\da-fA-F]{6}", value):
            shade = prop.removeprefix("--morph-edit-")
            if shade in shades:
                state["shades"][shade] = value.upper()
        elif sep and prop.startswith("--morph-role-") and (ref := re.fullmatch(r"var\(--morph-swatch-([\w-]+)\)", value)):
            if ref[1] in shades:
                state["roles"]["--" + prop.removeprefix("--morph-role-")] = ref[1]
        elif sep and prop in ("--morph-font-body", "--morph-font-heading", "--morph-root-size"):
            state["typography"][prop.removeprefix("--morph-")] = value
        else:
            raise ValueError("Проверьте свойства в блоке morph-editor в theme.css.")
    for level in range(1, 4):
        old_role = f"--clr-background-brand-{level}-rest"
        new_role = f"--clr-background-accent_surface-{level}-rest"
        if old_role in state["roles"] and new_role in palette["roles"]:
            state["roles"].setdefault(new_role, state["roles"].pop(old_role))
    return before, after.removeprefix("\r\n") if after.startswith("\r\n") else after.removeprefix("\n"), palette, state


def normalized_hex(value):
    if not isinstance(value, str) or not re.fullmatch(r"#?(?:[\da-fA-F]{3}|[\da-fA-F]{6})", value.strip(), re.ASCII):
        raise ValueError("Введите HEX из трёх или шести цифр.")
    digits = value.strip().lstrip("#").upper()
    return "#" + ("".join(c * 2 for c in digits) if len(digits) == 3 else digits)


def apply_change(change, palette, state):
    shades = palette_shades(palette)
    fields = set(change) - {"revision"}
    if fields == {"shade", "hex"}:
        shade, value = change["shade"], change["hex"]
        if not isinstance(shade, str) or shade not in shades:
            raise ValueError("Неизвестный оттенок.")
        if value is None:
            state["shades"].pop(shade, None)
        else:
            state["shades"][shade] = normalized_hex(value)
    elif fields == {"role", "shade"}:
        role, shade = change["role"], change["shade"]
        if not isinstance(role, str) or role not in palette["roles"]:
            raise ValueError("Неизвестный элемент палитры.")
        if shade is None:
            state["roles"].pop(role, None)
        elif isinstance(shade, str) and shade in shades:
            state["roles"][role] = shade
        else:
            raise ValueError("Неизвестный оттенок.")
    elif fields == {"typography"} and isinstance(change["typography"], dict):
        for name, value in change["typography"].items():
            rule = {"font-heading": FONT, "font-body": FONT, "root-size": SCALE}.get(name)
            if not rule or not isinstance(value, str) or not rule.fullmatch(value):
                raise ValueError("Проверьте шрифт и масштаб текста.")
            state["typography"][name] = value
    else:
        raise ValueError("Неизвестная настройка темы.")


def render_choices(state):
    lines = [f"  --morph-edit-{key}: {value};" for key, value in sorted(state["shades"].items())]
    lines += [f"  --morph-role-{key[2:]}: var(--morph-swatch-{value});" for key, value in sorted(state["roles"].items())]
    lines += [f"  --morph-{key}: {value};" for key, value in sorted(state["typography"].items())]
    return "\n".join([BEGIN, SELECTOR + " {", *lines, "}", END, ""]) if lines else ""


def save_theme(root, change):
    if not isinstance(change, dict) or not isinstance(change.get("revision"), str):
        raise ValueError("Обновите страницу и повторите сохранение.")
    # Editors running on different ports can share the same checkout.
    lock_name = "morph-kit-" + sha256(os.fsencode(root)).hexdigest() + ".sqlite3"
    with closing(sqlite3.connect(Path(gettempdir()) / lock_name, timeout=5)) as lock:
        lock.execute("BEGIN IMMEDIATE")
        before, after, palette, state = load_theme(root)
        if change["revision"] != state["revision"]:
            raise StaleTheme()
        apply_change(change, palette, state)
        target = root / "theme.css"
        choices = render_choices(state)
        separator = "\n" if choices and before and not before.endswith("\n") else ""
        content = (before + separator + choices + after).encode()
        if content != target.read_bytes():
            with NamedTemporaryFile(dir=root, prefix=".morph-theme-", delete=False) as temp:
                stage = Path(temp.name)
            try:
                stage.write_bytes(content)
                stage.chmod(target.stat().st_mode)
                if load_theme(root)[3]["revision"] != change["revision"]:
                    raise StaleTheme()
                os.replace(stage, target)
            finally:
                stage.unlink(missing_ok=True)
        return load_theme(root)[3]


class ProjectHandler(SimpleHTTPRequestHandler):
    def send_json(self, code, data, body=True):
        encoded = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.end_headers()
        if body:
            self.wfile.write(encoded)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def send_head(self):
        route = urlsplit(self.path).path
        if route == "/theme.css":
            # HTTP dates cannot distinguish two palette saves in the same second.
            del self.headers["If-Modified-Since"]
        if route == "/api/palette":
            try:
                self.send_json(200, load_theme(self.server.root)[3], self.command != "HEAD")
            except (OSError, ValueError) as error:
                self.send_json(503, {"message": str(error)}, self.command != "HEAD")
            return None
        file = Path(self.translate_path(self.path)).resolve()
        if (not file.is_relative_to(self.server.root) or
                any(p.startswith(".") for p in file.relative_to(self.server.root).parts)):
            self.send_error(404)
            return None
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404)
        return None

    def do_POST(self):
        if urlsplit(self.path).path != "/api/palette":
            return self.send_error(404)
        host = self.headers.get("Host", "")
        if (host not in {f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}"} or
                self.headers.get("Origin") != "http://" + host or self.headers.get("Sec-Fetch-Site") == "cross-site"):
            return self.send_json(403, {"message": "Откройте локальную страницу проекта."})
        if self.headers.get_content_type() != "application/json":
            return self.send_json(415, {"message": "Нужны настройки в формате JSON."})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 4096:
                raise ValueError("Неверный размер запроса.")
            self.send_json(200, save_theme(self.server.root, json.loads(self.rfile.read(length))))
        except StaleTheme:
            self.send_json(409, {"message": "Тема изменилась в другой вкладке. Проверьте новое значение и повторите выбор."})
        except (ValueError, UnicodeError) as error:
            self.send_json(422, {"message": str(error)})
        except (OSError, sqlite3.Error):
            self.send_json(503, {"message": "Не удалось записать theme.css. Проверьте доступ к папке проекта."})


def create_server(root, port):
    root = root.resolve()
    server = ThreadingHTTPServer(("127.0.0.1", port), partial(ProjectHandler, directory=str(root)))
    server.root = root
    return server


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8000)
    with create_server(ROOT, parser.parse_args().port) as server:
        print(f"Morph UI Kit · http://127.0.0.1:{server.server_port}/", flush=True)
        server.serve_forever()

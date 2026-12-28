"""Run the project's local demo HTTP handler inside the standalone HTML."""
import base64
from email.message import Message
from http.cookies import SimpleCookie
from io import BytesIO
import json
from pathlib import Path
from types import SimpleNamespace

from durance.api import COOKIE, serve
from durance.demo import seed_demo
from durance.store import initialize

DB = Path("/tmp/durance-demo.sqlite3")
SERVER = SimpleNamespace(durance_db=str(DB), server_port=80, server_address=("127.0.0.1", 80))
DEVICE = ""
PREVIOUS = None


def start(saved):
    global DEVICE
    if saved:
        DEVICE, contents = saved.split(".", 1)
        DB.write_bytes(base64.b64decode(contents))
    initialize(DB, json.loads(Path("inventory.json").read_text(encoding="utf-8")))
    if not saved:
        seed_demo(DB)


class Request:
    def __init__(self, path, method, body):
        self.path = path
        self.command = method
        self.server = SERVER
        self.client_address = ("127.0.0.1", 0)
        self.rfile = BytesIO(body.encode("utf-8"))
        self.wfile = BytesIO()
        self.headers = Message()
        self.headers["Host"] = "127.0.0.1:80"
        self.headers["Origin"] = "http://127.0.0.1:80"
        self.headers["Content-Type"] = "application/json"
        self.headers["Content-Length"] = str(self.rfile.getbuffer().nbytes)
        if DEVICE:
            self.headers["Cookie"] = f"{COOKIE}={DEVICE}"
        self.response_headers = {}

    def send_response(self, code):
        self.status = code

    def send_header(self, name, value):
        self.response_headers[name] = value

    def end_headers(self):
        pass


def handle(path, method, body):
    global DEVICE, PREVIOUS
    req = Request(path, method, body)
    serve(req)
    cookie = req.response_headers.pop("Set-Cookie", "")
    if cookie:
        DEVICE = SimpleCookie(cookie)[COOKIE].value
    payload = req.wfile.getvalue()
    binary = "Content-Disposition" in req.response_headers
    result = {
        "status": req.status,
        "headers": req.response_headers,
        "binary": binary,
        "body": base64.b64encode(payload).decode("ascii") if binary else payload.decode("utf-8"),
    }
    snapshot = DB.read_bytes()
    if snapshot != PREVIOUS or cookie:
        result["snapshot"] = DEVICE + "." + base64.b64encode(snapshot).decode("ascii")
        PREVIOUS = snapshot
    return json.dumps(result, ensure_ascii=False)

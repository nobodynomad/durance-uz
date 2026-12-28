from http.cookies import SimpleCookie, CookieError
import json
import re
import sqlite3
from urllib.parse import parse_qsl, urlsplit

from .admin import boutiques, queue, remove_boutique, save_boutique, spreadsheet
from .demo import change_client_reserve, operator_demo_orders, reset_operator_demo
from .orders import Orders
from .store import OPERATORS, Problem, dump, transaction

PREFIX = "/api/durance/"
COOKIE = "durance_session"


def dispatch(shop, method, route, q, data, *, local_demo=False):
    if method == "GET":
        if route == "state":
            return shop.state()
        if route == "buyer/receipt":
            row = shop.db.execute("SELECT id FROM orders WHERE device=? AND request_key=? AND archived=0",
                                  (shop.device, q.get("key", ""))).fetchone()
            return dict(order=shop.public(shop.get(row["id"], "buyer")) if row else None)
        if route == "delivery/quote":
            return shop.quotes(shop.cart()["amount"])
        if route == "me/orders":
            return shop.mine()
        if route == "admin/orders":
            result = queue(shop, q)
            result["canResetDemo"] = local_demo and bool(operator_demo_orders(shop))
            return result
        if route == "admin/export":
            return spreadsheet(queue(shop, q)["rows"])
        if route == "admin/boutiques":
            return boutiques(shop)
        match = re.fullmatch(r"(buyer|me|admin)/orders/(\d+)", route)
        if match:
            scope = match[1]
            order = shop.get(int(match[2]), {"me": "customer", "admin": "staff", "buyer": "buyer"}[scope])
            result = shop.public(order, scope == "admin")
            if scope == "admin":
                result["operators"] = OPERATORS
                result["related"] = [dict(id=r[0], number=f"DU-{r[0]:06d}") for r in shop.db.execute(
                    "SELECT id FROM orders WHERE customer=? AND id!=? AND archived=0 ORDER BY id DESC", (order["phone"], order["id"]))]
            return result
    if method == "POST":
        if route == "cart":
            shop.change_cart(data)
            return shop.state()
        if route == "cart/clear":
            return shop.clear_cart()
        if route == "cart/import":
            return shop.import_cart(data)
        if route == "orders":
            return shop.create(data)
        if route == "me/demo-reserve":
            if not local_demo:
                raise Problem("forbidden", 403)
            return change_client_reserve(shop, data.get("action"))
        if route == "admin/demo-orders/reset":
            if not local_demo:
                raise Problem("forbidden", 403)
            return reset_operator_demo(shop)
        if route in ("auth/code", "auth/verify", "auth/logout", "auth/profile"):
            return shop.auth(route.split("/")[1], data, local_demo=local_demo)
        if route == "admin/logout":
            shop.db.execute("UPDATE devices SET operator=NULL WHERE id=?", (shop.device,))
            return {}
        if route == "admin/boutiques":
            return save_boutique(shop, data)
        if route == "admin/boutiques/remove":
            return remove_boutique(shop, data)
        match = re.fullmatch(r"(buyer|admin)/orders/(\d+)/([a-z]+)", route)
        if match:
            action = shop.staff_action if match[1] == "admin" else shop.buyer_action
            return action(int(match[2]), match[3], data)
    raise Problem("missing", 404)


def serve(handler):
    url = urlsplit(handler.path)
    result, status, cookie = None, 200, None
    try:
        if not handler.server.durance_db:
            raise Problem("missing", 404)
        host = handler.headers.get("Host", "")
        if host not in (f"127.0.0.1:{handler.server.server_port}", f"localhost:{handler.server.server_port}"):
            raise Problem("forbidden", 403)
        data = {}
        if handler.command == "POST":
            if handler.headers.get("Origin") != "http://" + host or handler.headers.get("Sec-Fetch-Site") == "cross-site":
                raise Problem("forbidden", 403)
            length = int(handler.headers.get("Content-Length", 0))
            if handler.headers.get_content_type() != "application/json" or not 0 < length <= 65536:
                raise Problem("validation", 400)
            data = json.loads(handler.rfile.read(length))
            if not isinstance(data, dict):
                raise Problem("validation", 400)
        cookies = SimpleCookie(handler.headers.get("Cookie", ""))
        device = cookies[COOKIE].value if COOKIE in cookies else None
        with transaction(handler.server.durance_db) as db:
            shop = Orders(db, device)
            shop.ensure_device()
            shop.sweep()
            # Preserve elapsed reservations and recorded OTP attempts when a command is rejected.
            # Keep the clock check and the command inside the same write transaction.
            db.execute("SAVEPOINT command")
            try:
                result = dispatch(shop, handler.command, url.path[len(PREFIX):],
                                  dict(parse_qsl(url.query, keep_blank_values=True)), data,
                                  local_demo=handler.server.server_address[0] == handler.client_address[0] == "127.0.0.1")
                if handler.command == "POST" and url.path == PREFIX + "orders":
                    status = 201
            except Problem as error:
                if not error.keep_changes:
                    db.execute("ROLLBACK TO command")
                status, result = error.status, dict(error=error.code, **error.details)
            db.execute("RELEASE command")
            if shop.device != device:
                cookie = shop.device
    except Problem as error:
        status, result = error.status, dict(error=error.code, **error.details)
    except (ValueError, UnicodeError, CookieError):
        status, result = 400, dict(error="validation")
    except sqlite3.Error:
        status, result = 503, dict(error="network")
    excel = isinstance(result, bytes)
    payload = result if excel else dump(result).encode()
    handler.send_response(status)
    if cookie:
        handler.send_header("Set-Cookie", f"{COOKIE}={cookie}; HttpOnly; SameSite=Strict; Path=/api/durance; Max-Age=2592000")
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" if excel else "application/json; charset=utf-8")
    if excel:
        handler.send_header("Content-Disposition", 'attachment; filename="durance-orders.xlsx"')
    handler.send_header("Content-Length", str(len(payload)))
    handler.end_headers()
    if handler.command != "HEAD":
        handler.wfile.write(payload)

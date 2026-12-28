"""Transactional local adapters for stock, customer identity, carts and notifications."""
from contextlib import closing, contextmanager
import hashlib
import hmac
import json
import re
import secrets
import sqlite3
import time

MINUTE = 60
LOGIN_CODE_SECONDS = 10 * MINUTE
RESERVE_SECONDS = 30 * MINUTE
OPERATORS = {"aziza": "Азиза Каримова", "timur": "Тимур Алиев"}
DEMO_OPERATORS = {"admin@example.com": "aziza", "operator1@test.com": "timur"}
CLIENT_EMAIL = "client1@test.com"
CLIENT_PHONE = "+998900000001"
PICKUP = {"ru": "Ташкент, ул. Сайилгох, 12", "uz": "Toshkent, Sayilgoh ko‘chasi, 12"}
DEMO_BOUTIQUES = (
    ("Durance · Мирабад", "Durance · Mirobod", "Ежедневно, 10:00–21:00", "Har kuni, 10:00–21:00",
     "Ташкент, ул. Айбека, 24", "Toshkent, Oybek ko‘chasi, 24"),
    ("Durance · Чиланзар", "Durance · Chilonzor", "Ежедневно, 10:00–20:00", "Har kuni, 10:00–20:00",
     "Ташкент, пр. Бунёдкор, 7", "Toshkent, Bunyodkor shohko‘chasi, 7"),
    ("Durance · Юнусабад", "Durance · Yunusobod", "Ежедневно, 09:00–20:00", "Har kuni, 09:00–20:00",
     "Ташкент, пр. Амира Темура, 105", "Toshkent, Amir Temur shohko‘chasi, 105"),
    ("Durance · Мирзо-Улугбек", "Durance · Mirzo Ulug‘bek", "Ежедневно, 10:00–22:00", "Har kuni, 10:00–22:00",
     "Ташкент, ул. Буюк Ипак Йули, 18", "Toshkent, Buyuk Ipak Yo‘li ko‘chasi, 18"),
)
ONLINE = ("click", "payme")
COD = "cash_on_delivery"
REASONS = ("customer_request", "out_of_stock", "no_contact", "delivery_refused", "payment_failed", "other")
TERMINAL = ("COMPLETED", "CANCELLED", "EXPIRED")


class Problem(Exception):
    def __init__(self, code, status=422, keep_changes=False, **details):
        super().__init__(code)
        self.code, self.status, self.details = code, status, details
        self.keep_changes = keep_changes


def dump(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def integer(value, field, minimum=0, maximum=10**12):
    if type(value) is not int or not minimum <= value <= maximum:
        raise Problem("validation", field=field)
    return value


def string(data, field, maximum, minimum=0):
    value = data.get(field, "")
    if not isinstance(value, str) or not minimum <= len(value.strip()) <= maximum:
        raise Problem("validation", field=field)
    return value.strip()


def email_field(data, *, optional=False):
    email = string(data, "email", 254).lower()
    if optional and not email:
        return ""
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise Problem("validation", field="email")
    return email


def phone_field(data):
    phone = re.sub(r"[()\s-]", "", string(data, "phone", 32))
    if not re.fullmatch(r"\+998[0-9]{9}", phone):
        raise Problem("validation", field="phone")
    return phone


def code_field(data):
    code = string(data, "code", 6, 6)
    if not re.fullmatch(r"[0-9]{6}", code):
        raise Problem("validation", field="code")
    return code


def contact_fields(data):
    if "firstName" in data or "lastName" in data:
        first_name = string(data, "firstName", 100, 1)
        last_name = string(data, "lastName", 100, 1)
        name = f"{first_name} {last_name}"
        if len(name) > 100:
            raise Problem("validation", field="lastName")
    else:
        name = string(data, "name", 100, 2)
        first_name = last_name = None
    return name, phone_field(data), first_name, last_name


def delivery_price(tariff, amount):
    threshold = tariff["threshold"]
    if tariff["method"] == "pickup" or (threshold is not None and amount >= threshold):
        return 0
    return tariff["price"]


CUSTOMERS = """CREATE TABLE IF NOT EXISTS customers (
    phone TEXT PRIMARY KEY NOT NULL, email TEXT NOT NULL DEFAULT '', name TEXT, first_name TEXT, last_name TEXT)"""

SCHEMA = """
CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, customer TEXT, operator TEXT, imported INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS codes (recipient TEXT PRIMARY KEY, device TEXT, digest TEXT, issued INTEGER, attempts INTEGER, locked INTEGER);
CREATE TABLE IF NOT EXISTS demo_login_challenges (device TEXT PRIMARY KEY, recipient TEXT NOT NULL, issued INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS inventory (id TEXT PRIMARY KEY, sku TEXT, labels TEXT, price INTEGER, stock INTEGER);
CREATE TABLE IF NOT EXISTS carts (owner TEXT, item TEXT, qty INTEGER, price INTEGER, old_price INTEGER, limited INTEGER,
                                  PRIMARY KEY(owner,item));
CREATE TABLE IF NOT EXISTS tariffs (id INTEGER PRIMARY KEY, method TEXT, city TEXT, city_uz TEXT, price INTEGER,
                                    threshold INTEGER, eta TEXT, eta_uz TEXT, active INTEGER,
                                    address TEXT NOT NULL DEFAULT '', address_uz TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY, customer TEXT, device TEXT, request_key TEXT,
                                   status TEXT, expires INTEGER, data TEXT, archived INTEGER NOT NULL DEFAULT 0,
                                   UNIQUE(device,request_key));
CREATE INDEX IF NOT EXISTS orders_customer ON orders(customer);
CREATE INDEX IF NOT EXISTS orders_expiry ON orders(status,expires);
CREATE TABLE IF NOT EXISTS reservations (order_id INTEGER, item TEXT, qty INTEGER, status TEXT, PRIMARY KEY(order_id,item));
CREATE INDEX IF NOT EXISTS reserved_stock ON reservations(item,status);
CREATE TABLE IF NOT EXISTS events (payment TEXT PRIMARY KEY, order_id INTEGER, provider TEXT, amount INTEGER,
                                   outcome TEXT, due INTEGER, result TEXT);
CREATE INDEX IF NOT EXISTS due_events ON events(result,due);
CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY, device TEXT, recipient TEXT, kind TEXT, sent INTEGER, data TEXT);
CREATE TABLE IF NOT EXISTS exports_1c (order_id INTEGER PRIMARY KEY, sent INTEGER, data TEXT);
"""


def migrate_customer_logins(db):
    db.execute(CUSTOMERS)
    for table in ("codes", "demo_login_challenges", "outbox"):
        if any(col[1] == "email" for col in db.execute(f"PRAGMA table_info({table})")):
            db.execute(f"ALTER TABLE {table} RENAME COLUMN email TO recipient")
    if any(col[1] == "phone" and col[5] for col in db.execute("PRAGMA table_info(customers)")):
        return

    # Keep old profiles without a phone and their carts unclaimed. An e-mail
    # session cannot prove ownership of the new login number.
    db.execute("ALTER TABLE customers RENAME TO legacy_customers")
    db.execute(CUSTOMERS)
    db.execute("UPDATE devices SET customer=NULL WHERE customer IS NOT NULL")
    db.execute("DELETE FROM demo_login_challenges")
    db.execute("DELETE FROM codes")
    for email, name, phone, first, last in db.execute(
            "SELECT email,name,phone,first_name,last_name FROM legacy_customers ORDER BY email=? DESC", (CLIENT_EMAIL,)):
        if email == CLIENT_EMAIL:
            phone = CLIENT_PHONE
        if not phone:
            continue
        db.execute("INSERT OR IGNORE INTO customers VALUES (?,?,?,?,?)", (phone, email, name, first, last))
        db.execute("""INSERT INTO carts SELECT ?,item,qty,price,old_price,limited FROM carts WHERE owner=?
                      ON CONFLICT(owner,item) DO UPDATE SET qty=qty+excluded.qty""", ("user:" + phone, "user:" + email))
        db.execute("DELETE FROM carts WHERE owner=?", ("user:" + email,))
    for oid, email, raw in db.execute("SELECT id,customer,data FROM orders").fetchall():
        order = json.loads(raw)
        if email == CLIENT_EMAIL:
            order["phone"] = CLIENT_PHONE
            raw = dump(order)
        phone = order["phone"]
        db.execute("INSERT OR IGNORE INTO customers (phone,email,name) VALUES (?,?,?)", (phone, email, order["name"]))
        db.execute("UPDATE orders SET customer=?,data=? WHERE id=?", (phone, raw, oid))


def initialize(path, manifest):
    with closing(sqlite3.connect(path)) as db, db:
        db.execute("PRAGMA journal_mode=WAL")
        db.executescript(SCHEMA)
        db.execute("BEGIN IMMEDIATE")
        columns = {row[1] for row in db.execute("PRAGMA table_info(customers)")}
        if columns and "first_name" not in columns:
            db.execute("ALTER TABLE customers ADD COLUMN first_name TEXT")
            db.execute("ALTER TABLE customers ADD COLUMN last_name TEXT")
        migrate_customer_logins(db)
        if "archived" not in {row[1] for row in db.execute("PRAGMA table_info(orders)")}:
            db.execute("ALTER TABLE orders ADD COLUMN archived INTEGER NOT NULL DEFAULT 0")
        db.executemany("INSERT OR IGNORE INTO inventory VALUES (?,?,?,?,?)", [
            (p["id"], p["sku"], dump(p["labels"]), p["price"], p["stock"]) for p in manifest])
        legacy_tariffs = "address" not in {row[1] for row in db.execute("PRAGMA table_info(tariffs)")}
        if legacy_tariffs:
            db.execute("ALTER TABLE tariffs ADD COLUMN address TEXT NOT NULL DEFAULT ''")
            db.execute("ALTER TABLE tariffs ADD COLUMN address_uz TEXT NOT NULL DEFAULT ''")
            db.execute("UPDATE tariffs SET address=?,address_uz=? WHERE method='pickup'", (PICKUP["ru"], PICKUP["uz"]))
        empty_tariffs = not db.execute("SELECT id FROM tariffs LIMIT 1").fetchone()
        if empty_tariffs:
            db.executemany("""INSERT INTO tariffs (method,city,city_uz,price,threshold,eta,eta_uz,active,address,address_uz)
                             VALUES (?,?,?,?,?,?,?,1,?,?)""", [
                ("courier", "Ташкент", "Toshkent", 25000, 700000, "1–2 дня", "1–2 kun", "", ""),
                ("courier", "Ташкентская область", "Toshkent viloyati", 45000, 1000000, "2–3 дня", "2–3 kun", "", ""),
                ("pickup", "Бутик Durance", "Durance butigi", 0, None, "Ежедневно, 10:00–20:00", "Har kuni, 10:00–20:00",
                 PICKUP["ru"], PICKUP["uz"])])
        if empty_tariffs or legacy_tariffs:
            db.executemany("""INSERT INTO tariffs (method,city,city_uz,price,threshold,eta,eta_uz,active,address,address_uz)
                             VALUES ('pickup',?,?,0,NULL,?,?,1,?,?)""", DEMO_BOUTIQUES)


@contextmanager
def transaction(path):
    with closing(sqlite3.connect(path, timeout=8)) as db, db:
        db.row_factory = sqlite3.Row
        db.execute("BEGIN IMMEDIATE")
        try:
            yield db
        except Problem as error:
            if error.keep_changes:
                db.commit()
            raise


class Shop:
    def __init__(self, db, device=None, now=None):
        self.db = db
        self.now = int(time.time()) if now is None else now
        self.device = device
        self.customer = self.operator = None
        if device:
            row = db.execute("SELECT * FROM devices WHERE id=?", (device,)).fetchone()
            if row:
                self.customer, self.operator = row["customer"], row["operator"]

    def ensure_device(self):
        if not self.device or not self.db.execute("SELECT 1 FROM devices WHERE id=?", (self.device,)).fetchone():
            self.device = secrets.token_urlsafe(32)
            self.db.execute("INSERT INTO devices(id) VALUES (?)", (self.device,))

    @property
    def owner(self):
        return "user:" + self.customer if self.customer else "guest:" + self.device

    def require_customer(self):
        if not self.customer:
            raise Problem("login", 401)

    def require_operator(self):
        if self.operator not in OPERATORS:
            raise Problem("operator_login", 403)

    def profile(self):
        if self.customer:
            row = self.db.execute("""SELECT email, name, phone, first_name AS firstName, last_name AS lastName
                                     FROM customers WHERE phone=?""", (self.customer,)).fetchone()
            return dict(row, demoClient=self.customer == CLIENT_PHONE)

    def stock(self):
        rows = self.db.execute("""SELECT i.*, MAX(0, stock - COALESCE(r.held,0)) AS available FROM inventory i
            LEFT JOIN (SELECT item,SUM(qty) AS held FROM reservations WHERE status IN ('ACTIVE','CONFIRMED')
            AND order_id NOT IN (SELECT id FROM orders WHERE archived=1)
            GROUP BY item) r ON r.item=i.id""")
        return {r["id"]: dict(r) for r in rows}

    def tariffs(self):
        return [dict(r) for r in self.db.execute("SELECT * FROM tariffs WHERE active=1 ORDER BY id")]

    def cart(self, inventory=None):
        inventory = inventory if inventory is not None else self.stock()
        lines = []
        for line in self.db.execute("SELECT * FROM carts WHERE owner=? ORDER BY rowid", (self.owner,)).fetchall():
            item = inventory[line["item"]]
            available, qty, price = item["available"], line["qty"], item["price"]
            old, limited = line["old_price"], line["limited"]
            if line["price"] != price:
                old = line["price"]
            if 0 < available < qty:
                qty, limited = available, available
            if (qty, price, old, limited) != (line["qty"], line["price"], line["old_price"], line["limited"]):
                self.db.execute("UPDATE carts SET qty=?,price=?,old_price=?,limited=? WHERE owner=? AND item=?",
                                (qty, price, old, limited, self.owner, item["id"]))
            lines.append(dict(id=item["id"], qty=qty, price=price, available=available, oldPrice=old,
                              limited=limited if limited == qty else None))
        count = sum(x["qty"] for x in lines if x["available"])
        amount = sum(x["qty"] * x["price"] for x in lines if x["available"])
        return dict(lines=lines, count=count, amount=amount)

    def change_cart(self, data):
        item_id = string(data, "id", 100, 1)
        item = self.stock().get(item_id)
        if not item:
            raise Problem("missing", 404)
        row = self.db.execute("SELECT qty,price FROM carts WHERE owner=? AND item=?", (self.owner, item_id)).fetchone()
        if "delta" in data:
            desired = max(0, (row["qty"] if row else 0) + integer(data["delta"], "qty", -1, 2**53-1))
        else:
            desired = integer(data.get("qty"), "qty", 0, 2**53-1)
        if desired == 0:
            self.db.execute("DELETE FROM carts WHERE owner=? AND item=?", (self.owner, item_id))
        elif item["available"]:
            qty = min(desired, item["available"])
            old = row["price"] if row and row["price"] != item["price"] else None
            self.db.execute("INSERT OR REPLACE INTO carts VALUES (?,?,?,?,?,?)",
                            (self.owner, item_id, qty, item["price"], old, qty if desired > qty else None))
        return item["available"]

    def clear_cart(self):
        self.db.execute("DELETE FROM carts WHERE owner=?", (self.owner,))
        return self.state()

    def quotes(self, amount):
        return [dict(t, fee=delivery_price(t, amount)) for t in self.tariffs()]

    def state(self):
        stock = self.stock()
        cart = self.cart(stock)
        imported = self.db.execute("SELECT imported FROM devices WHERE id=?", (self.device,)).fetchone()
        return dict(cart=cart, profile=self.profile(), tariffs=self.quotes(cart["amount"]), pickup=PICKUP,
                    inventory={k: dict(price=v["price"], available=v["available"]) for k, v in stock.items()},
                    needsImport=not imported or not imported[0], operator=self.operator, operators=OPERATORS, now=self.now)

    def merge_line(self, item, qty, price):
        self.db.execute("""INSERT INTO carts VALUES (?,?,?,?,NULL,NULL) ON CONFLICT(owner,item)
                           DO UPDATE SET qty=qty+excluded.qty""", (self.owner, item, qty, price))

    def import_cart(self, data):
        if not self.db.execute("SELECT imported FROM devices WHERE id=?", (self.device,)).fetchone()[0]:
            lines = data.get("lines")
            if not isinstance(lines, dict) or len(lines) > 200:
                raise Problem("validation")
            stock = self.stock()
            for item, qty in lines.items():
                if item in stock and type(qty) is int and 0 < qty <= 2**53-1:
                    self.merge_line(item, qty, stock[item]["price"])
            self.db.execute("UPDATE devices SET imported=1 WHERE id=?", (self.device,))
        return self.state()

    def notify_recipient(self, kind, recipient, payload, device=None):
        self.db.execute("INSERT INTO outbox VALUES (NULL,?,?,?,?,?)", (device or self.device, recipient, kind, self.now, dump(payload)))

    def auth(self, action, data, *, local_demo=False):
        if action == "logout":
            self.db.execute("DELETE FROM demo_login_challenges WHERE device=?", (self.device,))
            self.db.execute("DELETE FROM devices WHERE id=?", (self.device,))
            self.device = self.customer = self.operator = None
            self.ensure_device()
            return {}
        if action == "profile":
            self.require_customer()
            name, phone, first, last = contact_fields(data)
            if phone != self.customer:
                raise Problem("validation", field="phone")
            email = email_field(data, optional=True) if "email" in data else self.profile()["email"]
            self.db.execute("UPDATE customers SET name=?, email=?, first_name=?, last_name=? WHERE phone=?",
                            (name, email, first, last, self.customer))
            return self.profile()
        if "email" in data:
            recipient = email_field(data)
            if "phone" in data or not local_demo or recipient not in DEMO_OPERATORS:
                raise Problem("operator_login", 403)
        else:
            recipient = phone_field(data)
        if local_demo:
            return self._demo_auth(action, recipient, data)
        row = self.db.execute("SELECT * FROM codes WHERE recipient=?", (recipient,)).fetchone()
        if row and row["locked"] > self.now:
            raise Problem("locked", 429, until=row["locked"])
        if action == "code":
            if row and row["issued"] + MINUTE > self.now:
                raise Problem("resend", 429, until=row["issued"] + MINUTE)
            code = f"{secrets.randbelow(1000000):06d}"
            digest = hashlib.sha256((self.device + code).encode()).hexdigest()
            self.db.execute("INSERT OR REPLACE INTO codes VALUES (?,?,?,?,0,0)", (recipient, self.device, digest, self.now))
            self.notify_recipient("code", recipient, dict(code=code, expires=self.now + LOGIN_CODE_SECONDS))
            return dict(resend=self.now + MINUTE, expires=self.now + LOGIN_CODE_SECONDS)
        if not row or self.now >= row["issued"] + LOGIN_CODE_SECONDS or row["device"] != self.device:
            raise Problem("code_expired", 401)
        code = code_field(data)
        if not hmac.compare_digest(row["digest"], hashlib.sha256((self.device + code).encode()).hexdigest()):
            left = 2 - row["attempts"]
            until = self.now + LOGIN_CODE_SECONDS if left == 0 else 0
            self.db.execute("UPDATE codes SET attempts=attempts+1,locked=? WHERE recipient=?", (until, recipient))
            # This is a completed verification attempt, including the failed result.
            raise Problem("wrong_code" if left else "locked", 401 if left else 429,
                          keep_changes=True, remaining=left, until=until)
        self.db.execute("DELETE FROM codes WHERE recipient=?", (recipient,))
        return self._sign_in(recipient)

    def _demo_auth(self, action, recipient, data):
        if action == "code":
            self.db.execute("INSERT OR REPLACE INTO demo_login_challenges VALUES (?,?,?)",
                            (self.device, recipient, self.now))
            return dict(expires=self.now + LOGIN_CODE_SECONDS)
        row = self.db.execute("SELECT issued FROM demo_login_challenges WHERE device=? AND recipient=?",
                              (self.device, recipient)).fetchone()
        if not row or self.now >= row["issued"] + LOGIN_CODE_SECONDS:
            raise Problem("code_expired", 401)
        code_field(data)
        self.db.execute("DELETE FROM demo_login_challenges WHERE device=?", (self.device,))
        operator = DEMO_OPERATORS.get(recipient)
        if operator:
            self.customer, self.operator = None, operator
            self.db.execute("UPDATE devices SET customer=NULL, operator=? WHERE id=?", (self.operator, self.device))
            return dict(operator=self.operator)
        return self._sign_in(recipient)

    def _sign_in(self, phone):
        self.db.execute("INSERT OR IGNORE INTO customers (phone,name) VALUES (?,'')", (phone,))
        guest = "guest:" + self.device
        self.customer, self.operator = phone, None
        self.db.execute("UPDATE devices SET customer=?, operator=NULL WHERE id=?", (phone, self.device))
        for line in self.db.execute("SELECT * FROM carts WHERE owner=?", (guest,)).fetchall():
            self.merge_line(line["item"], line["qty"], line["price"])
        self.db.execute("DELETE FROM carts WHERE owner=?", (guest,))
        return self.profile()

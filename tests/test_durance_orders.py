from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import datetime, timezone
from io import BytesIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile
from xml.etree import ElementTree

from scripts.durance.api import dispatch
from scripts.durance.demo import (CLIENT_EMAIL, CLIENT_FIXTURE, CLIENT_PHONE, LEGACY_FIXTURE, OPERATOR_EMAIL,
                                  SampleOrder, client_scenarios, load_samples, seed_demo)
from scripts.durance.orders import Orders
from scripts.durance.store import COD, Problem, RESERVE_SECONDS, initialize, transaction


class OrderTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "shop.db"
        initialize(self.path, [dict(id="jasmine", sku="045240", price=125000, stock=5,
                                    labels={"ru": ["Жасмин", "180 г"], "uz": ["Yasmin", "180 g"]})])
        self.now = 1800000000
        self.buyer, self.staff, self.other = [self.device() for _ in range(3)]
        self.post(self.staff, "auth/code", email="admin@example.com", local_demo=True)
        self.post(self.staff, "auth/verify", email="admin@example.com", code="123456", local_demo=True)

    def device(self):
        with transaction(self.path) as db:
            shop = Orders(db, now=self.now)
            shop.ensure_device()
            return shop.device

    def request(self, device, method, route, data=None, query=None, *, local_demo=False):
        with transaction(self.path) as db:
            shop = Orders(db, device, self.now)
            shop.sweep()
            return dispatch(shop, method, route, query or {}, data or {}, local_demo=local_demo)

    def post(self, device, route, *, local_demo=False, **data):
        return self.request(device, "POST", route, data, local_demo=local_demo)

    def get(self, device, route, **query):
        return self.request(device, "GET", route, query=query)

    @contextmanager
    def problem(self, code):
        with self.assertRaises(Problem) as error:
            yield
        self.assertEqual(error.exception.code, code)

    def draft(self, method="click", delivery="courier", who=None, email="client@example.test", phone="+998 (90) 111-22-33"):
        who = who or self.buyer
        cart = self.post(who, "cart", id="jasmine", qty=1)["cart"]
        return dict(key="checkout-" + str(self.now), name="Анна Алиева", phone=phone,
                    email=email, payment=method, offer=True, privacy=True, delivery=delivery,
                    address="Навои 2", tariff=1 if delivery == "courier" else 3,
                    fee=25000 if delivery == "courier" else 0, lines=cart["lines"])

    def order(self, **args):
        return self.post(args.get("who", self.buyer), "orders", **self.draft(**args))

    def event(self, order, outcome):
        pay = order["payments"][-1]
        return self.post(self.buyer, f'buyer/orders/{order["id"]}/provider', payment=pay["id"],
                         amount=order["total"], provider=pay["provider"], outcome=outcome)

    def mail(self, recipient):
        with transaction(self.path) as db:
            rows = db.execute("SELECT kind, data FROM outbox WHERE recipient=? ORDER BY id DESC", (recipient,))
            return [dict(kind=row["kind"], data=json.loads(row["data"])) for row in rows]

    def login(self, who, phone):
        self.post(who, "auth/code", phone=phone)
        code = self.mail(phone)[0]["data"]["code"]
        self.post(who, "auth/verify", phone=phone, code=code)

    def inventory(self):
        with transaction(self.path) as db:
            return Orders(db).stock()

    def set_inventory(self, id, stock, price):
        with transaction(self.path) as db:
            db.execute("UPDATE inventory SET stock=?,price=? WHERE id=?", (stock, price, id))

    def test_cart_migration_cap_price_stock_and_empty(self):
        self.post(self.buyer, "cart/import", lines={"jasmine": 9})
        self.post(self.buyer, "cart/import", lines={"jasmine": 2})
        cart = self.get(self.buyer, "state")["cart"]
        self.assertEqual((cart["count"], cart["lines"][0]["limited"]), (5, 5))
        self.set_inventory(id="jasmine", stock=2, price=130000)
        line = self.get(self.buyer, "state")["cart"]["lines"][0]
        self.assertEqual((line["qty"], line["oldPrice"], line["limited"]), (2, 125000, 2))
        self.set_inventory(id="jasmine", stock=0, price=130000)
        state = self.get(self.buyer, "state")
        self.assertEqual((state["cart"]["count"], state["cart"]["amount"], len(state["cart"]["lines"])), (0, 0, 1))
        self.assertFalse(self.post(self.buyer, "cart", id="jasmine", qty=0)["cart"]["lines"])

    def test_clear_cart_removes_unavailable_lines_for_the_current_owner(self):
        order = self.order(method=COD, delivery="pickup")
        self.post(self.buyer, "cart", id="jasmine", qty=2)
        self.post(self.other, "cart", id="jasmine", qty=1)
        self.set_inventory(id="jasmine", stock=1, price=125000)
        self.assertEqual(self.get(self.buyer, "state")["cart"]["lines"][0]["available"], 0)
        other_cart = self.get(self.other, "state")["cart"]
        cleared = dict(lines=[], count=0, amount=0)
        self.assertEqual(self.post(self.buyer, "cart/clear")["cart"], cleared)
        self.assertEqual(self.post(self.buyer, "cart/clear")["cart"], cleared)
        self.assertEqual(self.get(self.buyer, "state")["cart"], cleared)
        self.assertEqual(self.get(self.other, "state")["cart"], other_cart)
        self.assertEqual(self.get(self.buyer, f'buyer/orders/{order["id"]}')["reservation"], "CONFIRMED")

    def test_checkout_detects_stale_quotes_and_validates_fields_before_reserving(self):
        data = self.draft()
        with self.problem("validation"):
            self.post(self.buyer, "orders", **{k: v for k, v in data.items() if k != "email"})
        for change in (dict(offer=False), dict(privacy=False), dict(name="А"), dict(phone="+3"),
                       dict(email=""), dict(email="  "), dict(email="broken"), dict(address=" "),
                       dict(comment="a"*501), dict(apartment="a"*21)):
            with self.problem("validation"):
                self.post(self.buyer, "orders", **{**data, **change})
        self.set_inventory(id="jasmine", stock=5, price=125100)
        with self.problem("price_changed"):
            self.post(self.buyer, "orders", **data)
        data = self.draft()
        with transaction(self.path) as db:
            db.execute("UPDATE tariffs SET price=0 WHERE id=1")
        with self.problem("price_changed"):
            self.post(self.buyer, "orders", **data)
        self.set_inventory(id="jasmine", stock=0, price=125100)
        with self.problem("stock_changed"):
            self.post(self.buyer, "orders", **data)
        self.assertEqual(self.get(self.staff, "admin/orders")["counts"]["all"], 0)

    def test_concurrent_checkouts_last_unit_and_idempotent_resubmit(self):
        self.set_inventory(id="jasmine", stock=1, price=125000)
        buyers = [self.buyer, self.other]
        drafts = [self.draft(who=b) for b in buyers]
        def attempt(i):
            try:
                return self.post(buyers[i], "orders", **drafts[i])["id"]
            except Problem as e:
                return e.code
        with ThreadPoolExecutor(2) as pool:
            outcomes = list(pool.map(attempt, range(2)))
        self.assertCountEqual(outcomes, [1, "stock_changed"])
        winner = outcomes.index(1)
        self.assertEqual(attempt(winner), 1)
        self.assertEqual(self.get(self.buyer, "state")["inventory"]["jasmine"]["available"], 0)

    def test_delayed_callback_outlives_client_duplicate_and_stale_events(self):
        o = self.order()
        self.assertEqual(o["expires"] - o["created"], RESERVE_SECONDS)
        url = f'buyer/orders/{o["id"]}'
        self.event(o, "failure")
        self.now += 2
        failed = self.get(self.buyer, url)
        self.assertEqual((failed["status"], failed["payments"][-1]["status"]), ("AWAITING_PAYMENT", "FAILED"))
        retry = self.post(self.buyer, url + "/pay", provider="payme")
        with self.problem("payment_invalid"):
            self.event(o, "success")
        with self.problem("payment_invalid"):
            self.post(self.buyer, url+"/provider", provider="payme", amount=1, payment=retry["payments"][-1]["id"], outcome="success")
        self.event(retry, "delay")
        self.event(retry, "delay")
        self.assertEqual(self.get(self.other, "state")["inventory"]["jasmine"]["available"], 4)
        self.assertEqual(self.get(self.buyer, url)["status"], "AWAITING_PAYMENT")
        self.now += 9
        paid = self.get(self.buyer, url)
        self.assertEqual((paid["status"], paid["expires"], paid["reservation"]), ("PAID", None, "CONFIRMED"))
        self.assertEqual([p["status"] for p in paid["payments"]], ["FAILED", "PAID"])
        self.assertEqual(len([m for m in self.mail(o["email"]) if m["kind"] == "paid"]), 1)

    def test_expiry_releases_and_late_provider_cannot_restore_order(self):
        o = self.order()
        self.now += RESERVE_SECONDS - 2
        self.event(o, "delay")
        self.now += 9
        url = f'buyer/orders/{o["id"]}'
        expired = self.get(self.buyer, url)
        self.assertEqual((expired["status"], expired["reservation"], expired["reason"]), ("EXPIRED", "RELEASED", "payment_timeout"))
        with transaction(self.path) as db:
            self.assertEqual(db.execute("SELECT result FROM events").fetchone()[0], "rejected")
        self.assertEqual(self.get(self.buyer, "state")["inventory"]["jasmine"]["available"], 5)
        for _ in range(2):
            self.assertEqual(self.post(self.buyer, url+"/restore")["cart"]["count"], 1)
        with self.problem("expired"):
            self.post(self.buyer, url+"/pay")

    def test_customer_scope_operator_permissions_and_private_comments(self):
        o = self.order(method=COD)
        url = f'orders/{o["id"]}'
        with self.problem("missing"):
            self.get(self.other, "buyer/"+url)
        with self.problem("login"):
            self.get(self.buyer, "me/"+url)
        for route in ["admin/orders", "admin/"+url, "admin/export", "admin/boutiques"]:
            with self.problem("operator_login"):
                self.get(self.buyer, route)
        with self.problem("operator_login"):
            self.post(self.buyer, "admin/"+url+"/status", target="PROCESSING")
        self.login(self.other, "+998901112234")
        with self.problem("missing"):
            self.post(self.other, "buyer/"+url+"/cancel")
        self.assertEqual(self.get(self.other, "me/orders"), [])
        self.login(self.buyer, o["phone"])
        self.assertEqual(self.get(self.buyer, "me/orders")[0]["id"], o["id"])
        self.post(self.staff, "admin/"+url+"/status", target="PROCESSING", comment="секрет сборки")
        with self.problem("transition"):
            self.post(self.buyer, "buyer/"+url+"/cancel")
        detail = self.get(self.buyer, "me/"+url)
        self.assertNotIn("секрет", json.dumps(detail, ensure_ascii=False))
        self.assertNotIn("note", detail)
        self.assertEqual(self.get(self.staff, "admin/"+url)["assigned"], "aziza")

    def test_operator_changes_and_comments_are_private_and_chronological(self):
        order = self.order(method=COD)
        path = f'orders/{order["id"]}'
        admin = "admin/" + path
        self.post(self.other, "auth/code", email=OPERATOR_EMAIL, local_demo=True)
        self.post(self.other, "auth/verify", email=OPERATOR_EMAIL, code="123456", local_demo=True)
        self.post(self.staff, admin + "/assign", assigned="timur")
        self.post(self.staff, admin + "/assign", assigned="timur")
        with self.problem("validation"):
            self.post(self.staff, admin + "/assign", assigned="unknown")
        for invalid in ("  \n", "a" * 501):
            with self.problem("validation"):
                self.post(self.staff, admin + "/note", comment=invalid)
        self.post(self.other, admin + "/note", comment="  Первый\nкомментарий  ", actor="aziza", at=0)
        self.now += 60
        self.post(self.other, admin + "/assign", assigned="aziza")
        self.post(self.staff, admin + "/note", comment="Второй")
        self.post(self.staff, admin + "/assign", assigned=None)
        self.assertIsNone(self.get(self.staff, admin)["assigned"])
        self.post(self.other, admin + "/status", target="PROCESSING", comment="Взял в работу")
        detail = self.get(self.staff, admin)
        self.assertEqual(detail["assigned"], "timur")
        self.assertEqual(detail["note"], "Второй")
        self.assertEqual(detail["history"][1:-1], [
            dict(kind="assignment", previousAssigned=None, assigned="timur", actor="aziza", at=self.now-60),
            dict(kind="note", comment="Первый\nкомментарий", actor="timur", at=self.now-60),
            dict(kind="assignment", previousAssigned="timur", assigned="aziza", actor="timur", at=self.now),
            dict(kind="note", comment="Второй", actor="aziza", at=self.now),
            dict(kind="assignment", previousAssigned="aziza", assigned=None, actor="aziza", at=self.now),
            dict(kind="assignment", previousAssigned=None, assigned="timur", actor="timur", at=self.now),
        ])
        self.assertEqual(detail["history"][-1]["comment"], "Взял в работу")
        self.login(self.buyer, order["phone"])
        for public in (self.get(self.buyer, "buyer/" + path), self.get(self.buyer, "me/orders")[0]):
            self.assertEqual(public["history"], order["history"] + [dict(status="PROCESSING", at=self.now, reason="")])
            self.assertNotIn("assigned", public)
            self.assertNotIn("note", public)

    def test_legacy_note_keeps_its_text_without_inventing_an_author_or_time(self):
        oid = self.order(method=COD)["id"]
        with transaction(self.path) as db:
            shop = Orders(db, self.staff, self.now)
            order = shop.get(oid, "staff")
            order["note"] = "Старый комментарий"
            shop.save(order)
        path = f"admin/orders/{oid}"
        legacy = dict(kind="note", actor=None, at=None, comment="Старый комментарий")
        self.assertEqual(self.get(self.staff, path)["history"][-1], legacy)
        self.post(self.staff, path + "/assign", assigned="timur")
        self.post(self.staff, path + "/note", comment="Новый комментарий")
        notes = [event for event in self.get(self.staff, path)["history"] if event.get("kind") == "note"]
        self.assertEqual(notes, [legacy, dict(kind="note", actor="aziza", at=self.now, comment="Новый комментарий")])

    def test_courier_vs_pickup_cod_atomic_collection_and_writeoff(self):
        for delivery, expected_method in [("courier", "card"), ("pickup", "cash")]:
            with self.subTest(delivery=delivery):
                self.now += 1
                o = self.order(method=COD, delivery=delivery)
                self.assertEqual((o["status"],o["expires"],o["reservation"]), ("NEW",None,"CONFIRMED"))
                url = f'admin/orders/{o["id"]}/status'
                self.post(self.staff, url, target="PROCESSING")
                self.post(self.staff, url, target="READY")
                if delivery == "courier":
                    with self.problem("transition"):
                        self.post(self.staff, url, target="COMPLETED", method="cash")
                    self.post(self.staff, url, target="IN_DELIVERY")
                else:
                    with self.problem("transition"):
                        self.post(self.staff, url, target="IN_DELIVERY")
                with self.problem("validation"):
                    self.post(self.staff, url, target="COMPLETED")
                done = self.post(self.staff, url, target="COMPLETED", method=expected_method)
                self.assertEqual((done["payments"][-1]["status"],done["payments"][-1]["method"],done["reservation"]),
                                 ("PAID",expected_method,"WRITTEN_OFF"))
                with self.problem("transition"):
                    self.post(self.staff, url, target="COMPLETED", method=expected_method)
        self.assertEqual(self.get(self.buyer, "state")["inventory"]["jasmine"]["available"], 3)
        with transaction(self.path) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM exports_1c").fetchone()[0], 2)

    def test_selected_boutique_is_kept_with_the_order(self):
        boutiques = [t for t in self.get(self.buyer, "delivery/quote") if t["method"] == "pickup"]
        self.assertGreater(len({t["address"] for t in boutiques}), 1)
        boutique = boutiques[-1]
        order = self.post(self.buyer, "orders", **{**self.draft(method=COD, delivery="pickup"), "tariff": boutique["id"]})
        address = dict(ru=boutique["address"], uz=boutique["address_uz"])
        self.assertEqual((order["delivery"]["id"], order["pickup"], order["fee"]), (boutique["id"], address, 0))

        self.post(self.staff, "admin/boutiques", id=boutique["id"], city="Бутик", address="Новый адрес")
        self.post(self.staff, "admin/boutiques/remove", id=boutique["id"])
        saved = self.get(self.staff, f'admin/orders/{order["id"]}')
        self.assertEqual(saved["pickup"], address)
        self.assertEqual(saved["delivery"]["eta"], boutique["eta"])
        self.now += 1
        draft = self.draft(method=COD, delivery="pickup")
        with self.problem("tariff_changed"):
            self.post(self.buyer, "orders", **{**draft, "tariff": boutique["id"]})

    def test_operator_manages_only_free_pickup_locations(self):
        route = "admin/boutiques"
        original = self.get(self.staff, route)
        delivery = lambda: self.get(self.buyer, "delivery/quote")
        couriers = [t for t in delivery() if t["method"] == "courier"]
        self.assertTrue(couriers)
        self.assertEqual([b["id"] for b in original], [t["id"] for t in delivery() if t["method"] == "pickup"])
        self.assertTrue(all(not {"price", "threshold", "method"}.intersection(b) for b in original))
        for removed in ("admin/stock", "admin/tariffs"):
            with self.problem("missing"):
                self.get(self.staff, removed)
            with self.problem("missing"):
                self.post(self.staff, removed, id=1, price=0)
        fields = dict(city="Бутик", address="Ташкент", eta="10–21")
        with self.problem("operator_login"):
            self.post(self.buyer, route, **fields)
        for invalid in (dict(method="courier"), dict(price=100), dict(threshold=0), dict(address="")):
            with self.problem("validation"):
                self.post(self.staff, route, **{**fields, **invalid})
        with self.problem("boutique_missing"):
            self.post(self.staff, route, id=couriers[0]["id"], **fields)
        with self.problem("boutique_missing"):
            self.post(self.staff, route + "/remove", id=couriers[0]["id"])
        created = self.post(self.staff, route, **fields)[-1]
        self.assertEqual(created["address_uz"], fields["address"])
        self.assertEqual(next(t["fee"] for t in delivery() if t["id"] == created["id"]), 0)
        edited = self.post(self.staff, route, **{**created, "address": "Новый адрес", "address_uz": "Yangi manzil"})
        self.assertEqual(edited[-1]["address_uz"], "Yangi manzil")
        self.assertEqual(delivery()[-1]["address"], "Новый адрес")
        with self.problem("operator_login"):
            self.post(self.buyer, route + "/remove", id=created["id"])
        self.assertEqual(self.post(self.staff, route + "/remove", id=created["id"]), original)
        self.assertNotIn(created["id"], [t["id"] for t in delivery()])
        self.assertEqual([t for t in delivery() if t["method"] == "courier"], couriers)

    def test_cancel_reasons_refund_and_final_states(self):
        o = self.order()
        self.event(o,"success")
        self.now += 2
        self.login(self.buyer, o["phone"])
        url = f'orders/{o["id"]}'
        with self.problem("transition"):
            self.post(self.buyer, "buyer/"+url+"/cancel")
        for reason in ("", "other"):
            with self.problem("validation"):
                self.post(self.staff, "admin/"+url+"/cancel", reason=reason)
        cancelled = self.post(self.staff, "admin/"+url+"/cancel", reason="other", comment="проверка")
        self.assertEqual(cancelled["actions"], ["refund"])
        refunded = self.post(self.staff, "admin/"+url+"/refund")
        self.assertEqual(refunded["payments"][-1]["status"], "REFUNDED")
        with self.problem("transition"):
            self.post(self.staff, "admin/"+url+"/refund")
        self.assertEqual(self.mail(o["email"])[0]["kind"], "refund")
        self.assertEqual(self.get(self.buyer,"state")["inventory"]["jasmine"]["available"], 5)

    def test_login_code_timers_three_attempts_and_consumption(self):
        phone = "+998901112233"
        request = lambda: self.post(self.buyer, "auth/code", phone=phone)
        verify = lambda code: self.post(self.buyer, "auth/verify", phone=phone, code=code)
        challenge = request()
        self.assertEqual((challenge["resend"]-self.now, challenge["expires"]-self.now), (60,600))
        with self.problem("resend"):
            request()
        self.now += 60
        request()
        code = self.mail(phone)[0]["data"]["code"]
        wrong = "000000" if code != "000000" else "999999"
        for error in ("wrong_code","wrong_code","locked"):
            with self.problem(error):
                verify(wrong)
        with self.problem("locked"):
            request()
        with self.problem("locked"):
            verify(code)
        self.now += 600
        request()
        code = self.mail(phone)[0]["data"]["code"]
        self.now += 600
        with self.problem("code_expired"):
            verify(code)
        self.login(self.buyer, phone)
        with self.problem("code_expired"):
            verify(self.mail(phone)[0]["data"]["code"])
        with self.problem("missing"):
            self.get(self.buyer, "mail")

    def test_local_demo_login_uses_six_digits_without_sending_a_code(self):
        phone = "+998901112233"
        self.post(self.buyer, "auth/code", phone=phone, local_demo=True)
        self.assertEqual(self.mail(phone), [])
        with self.problem("code_expired"):
            self.post(self.other, "auth/verify", phone=phone, code="000000", local_demo=True)
        with self.problem("code_expired"):
            self.post(self.buyer, "auth/verify", phone=phone, code="000000")
        with self.problem("validation"):
            self.post(self.buyer, "auth/verify", phone=phone, code="12345a", local_demo=True)
        profile = self.post(self.buyer, "auth/verify", phone=phone, code="000000", local_demo=True)
        self.assertEqual(profile["phone"], phone)
        self.assertEqual(self.get(self.buyer, "me/orders"), [])
        self.assertEqual(self.mail(phone), [])
        with self.problem("code_expired"):
            self.post(self.buyer, "auth/verify", phone=phone, code="000000", local_demo=True)

    def test_local_demo_operator_role_comes_from_the_verified_email(self):
        order = self.order(method=COD)
        route = f'admin/orders/{order["id"]}'
        email = "admin@example.com"
        self.login(self.buyer, order["phone"])
        with self.problem("operator_login"):
            self.post(self.other, "auth/code", email=email)
        with self.problem("operator_login"):
            self.get(self.other, route)

        self.post(self.buyer, "auth/code", email=email, local_demo=True)
        with self.problem("operator_login"):
            self.get(self.buyer, route)
        with self.problem("code_expired"):
            self.post(self.other, "auth/verify", email=email, code="867530", local_demo=True)
        session = self.post(self.buyer, "auth/verify", email=email.upper(), code="867530", local_demo=True)
        self.assertEqual(session["operator"], "aziza")
        self.assertEqual(self.get(self.buyer, route)["id"], order["id"])
        with self.problem("login"):
            self.get(self.buyer, "me/orders")

        self.post(self.buyer, "auth/code", phone=order["phone"], local_demo=True)
        self.post(self.buyer, "auth/verify", phone=order["phone"], code="867530", operator="aziza", local_demo=True)
        self.assertEqual(self.get(self.buyer, "me/orders")[0]["id"], order["id"])
        with self.problem("operator_login"):
            self.get(self.buyer, route)
        self.post(self.staff, "admin/logout")
        with self.problem("operator_login"):
            self.get(self.staff, route)

    def test_customer_phone_is_verified_and_distinct_from_contact_email(self):
        for value in ("+99890111", "+79012345678", "+9989011122334", "test@example.com"):
            with self.problem("validation"):
                self.post(self.buyer, "auth/code", phone=value, local_demo=True)
        for params in (dict(email=CLIENT_EMAIL), dict(email=OPERATOR_EMAIL, phone=CLIENT_PHONE)):
            with self.problem("operator_login"):
                self.post(self.buyer, "auth/code", local_demo=True, **params)
        one = self.order(method=COD, email=CLIENT_EMAIL)
        other = self.order(method=COD, email=CLIENT_EMAIL, who=self.other, phone="+998901112234")
        self.now += 1
        two = self.order(method=COD, email="second@example.test")
        self.post(self.buyer, "auth/code", phone="+998 (90) 111-22-33", local_demo=True)
        with self.problem("code_expired"):
            self.post(self.buyer, "auth/verify", phone=other["phone"], code="123456", local_demo=True)
        profile = self.post(self.buyer, "auth/verify", phone=one["phone"], code="123456", local_demo=True)
        self.assertFalse(profile["demoClient"])
        self.assertEqual([o["id"] for o in self.get(self.buyer, "me/orders")], [two["id"], one["id"]])
        related = self.get(self.staff, f'admin/orders/{one["id"]}')["related"]
        self.assertEqual([o["id"] for o in related], [two["id"]])
        with self.problem("validation"):
            self.post(self.buyer, "auth/profile", name="Новый профиль", phone=other["phone"])
        self.now += 1
        with self.problem("validation"):
            self.order(method=COD, phone=other["phone"])
        updated = self.post(self.buyer, "auth/profile", name="Новый профиль", phone=one["phone"], email="new@test.com")
        self.assertEqual(updated["email"], "new@test.com")
        self.assertEqual(len(self.get(self.buyer, "me/orders")), 2)

    def test_email_database_migrates_once_preserving_demo_orders_and_cart(self):
        old_phone = "+998000000101"
        order = self.order(method=COD, email=CLIENT_EMAIL, phone=old_phone)
        with transaction(self.path) as db:
            db.execute("DROP TABLE customers")
            db.execute("CREATE TABLE customers (email TEXT PRIMARY KEY,name TEXT,phone TEXT)")
            db.execute("INSERT INTO customers VALUES (?,?,?)", (CLIENT_EMAIL, order["name"], old_phone))
            db.execute("UPDATE orders SET customer=?", (CLIENT_EMAIL,))
            db.execute("UPDATE devices SET customer=? WHERE id=?", (CLIENT_EMAIL, self.buyer))
            db.execute("INSERT INTO carts VALUES (?, 'jasmine', 2, 125000, NULL, NULL)", ("user:" + CLIENT_EMAIL,))
            for table in ("codes", "demo_login_challenges", "outbox"):
                db.execute(f"ALTER TABLE {table} RENAME COLUMN recipient TO email")
        initialize(self.path, [])
        initialize(self.path, [])
        self.assertIsNone(self.get(self.buyer, "state")["profile"])
        self.login(self.buyer, CLIENT_PHONE)
        state = self.get(self.buyer, "state")
        self.assertTrue(state["profile"]["demoClient"])
        self.assertEqual(state["profile"]["email"], CLIENT_EMAIL)
        self.assertEqual(state["cart"]["count"], 2)
        self.assertEqual(self.get(self.buyer, "me/orders"), [dict(order, phone=CLIENT_PHONE)])
        self.login(self.other, old_phone)
        self.assertEqual(self.get(self.other, "me/orders"), [])
        self.assertEqual(len(self.get(self.staff, "admin/orders")["rows"]), 1)

    def test_seeded_demo_accounts_have_distinct_roles_and_preserve_existing_data(self):
        initialize(self.path, [dict(id=f"candle-{n}", sku=f"SKU-{n}", price=100000 + n * 5000, stock=12,
                                    labels={"ru": [f"Свеча {n}", "180 г"], "uz": [f"Sham {n}", "180 g"]})
                               for n in range(1, 13)])
        existing = self.order(method=COD, who=self.other, email="previous@example.test")
        self.post(self.buyer, "auth/code", phone=CLIENT_PHONE, local_demo=True)
        self.post(self.buyer, "auth/verify", phone=CLIENT_PHONE, code="123456", local_demo=True)
        self.post(self.buyer, "cart", id="jasmine", qty=2)
        with transaction(self.path) as db:
            load_samples(db, [
                SampleOrder(0, self.now - 2 * 86400, "COMPLETED", "courier", COD, key=LEGACY_FIXTURE + "-1"),
                SampleOrder(0, self.now - 3600, "COMPLETED", "pickup", COD, key=LEGACY_FIXTURE + "-2"),
            ], self.now)
            kept_id, duplicate_id = [row[0] for row in db.execute(
                "SELECT id FROM orders WHERE request_key LIKE ? ORDER BY id", (LEGACY_FIXTURE + "-%",))]
            stock = dict(db.execute("SELECT id, stock FROM inventory"))

        self.assertTrue(seed_demo(self.path, now=self.now))
        state = self.get(self.buyer, "state")
        self.assertTrue(all(state["profile"][name] for name in ("firstName", "lastName", "phone")))
        self.assertEqual(state["cart"]["count"], 2)
        customer_orders = self.get(self.buyer, "me/orders")
        self.assertEqual(len(customer_orders), 13)
        self.assertIn(kept_id, {o["id"] for o in customer_orders})
        with self.problem("missing"):
            self.get(self.buyer, f"me/orders/{duplicate_id}")

        with self.problem("operator_login"):
            self.post(self.other, "auth/code", email=OPERATOR_EMAIL)
        with self.problem("operator_login"):
            self.get(self.other, "admin/orders")
        self.post(self.other, "auth/code", email=OPERATOR_EMAIL, local_demo=True)
        operator = self.post(self.other, "auth/verify", email=OPERATOR_EMAIL, code="654321", local_demo=True)
        self.assertEqual(operator["operator"], "timur")
        completed_today = self.get(self.other, "admin/orders", tab="done", date="today")["rows"]
        closed_today = self.get(self.other, "admin/orders", tab="closed", date="today")["rows"]
        self.assertEqual([o["id"] for o in completed_today], [kept_id])
        self.assertEqual([o["status"] for o in closed_today], ["CANCELLED"])
        orders = self.get(self.other, "admin/orders", tab="all", date="all")["rows"]
        demo_orders = [order for order in orders if order["assigned"] == "timur"]
        self.assertCountEqual([o["status"] for o in demo_orders], [
            "NEW", "AWAITING_PAYMENT", "AWAITING_PAYMENT", "PAID", "PROCESSING", "READY", "READY", "READY",
            "IN_DELIVERY", "IN_DELIVERY", "COMPLETED", "CANCELLED", "CANCELLED", "CANCELLED", "EXPIRED",
        ])
        self.assertCountEqual([(o["delivery"]["method"], o["payments"][-1]["provider"] == COD)
                               for o in demo_orders if o["status"] == "READY"],
                              [("courier", False), ("pickup", False), ("pickup", True)])
        self.assertCountEqual([o["payments"][-1]["provider"] == COD for o in demo_orders if o["status"] == "IN_DELIVERY"],
                              [False, True])
        self.assertIn(existing["id"], [order["id"] for order in orders])
        another = next(order for order in demo_orders if order["email"] != CLIENT_EMAIL)
        with self.problem("missing"):
            self.get(self.buyer, f'me/orders/{another["id"]}')

        self.assertEqual(state["profile"]["phone"], CLIENT_PHONE)
        self.assertTrue(all(o["phone"] == CLIENT_PHONE for o in customer_orders))
        boutiques = self.get(self.other, "admin/boutiques")
        self.assertEqual(len(boutiques), 5)
        inventory = self.inventory()
        self.assertTrue(any(0 < i["available"] < i["stock"] for i in inventory.values()))
        order_path = f'admin/orders/{customer_orders[0]["id"]}'
        self.post(self.other, order_path + "/note", comment="Пример уже проверен")
        self.assertFalse(seed_demo(self.path, now=self.now))
        self.assertEqual(len(self.get(self.other, "admin/orders", tab="all", date="all")["rows"]), len(orders))
        self.assertEqual(self.get(self.other, order_path)["note"], "Пример уже проверен")
        self.assertEqual(self.get(self.other, "admin/boutiques"), boutiques)
        self.assertEqual(self.inventory(), inventory)
        with transaction(self.path) as db:
            self.assertEqual(dict(db.execute("SELECT id, stock FROM inventory")), stock)
            self.assertEqual(db.execute("SELECT archived FROM orders WHERE id=?", (duplicate_id,)).fetchone()[0], 1)

    def test_demo_reserve_controls_switch_the_same_sample_orders_between_states(self):
        with transaction(self.path) as db:
            load_samples(db, [spec for spec in client_scenarios(self.now)
                              if spec.status in ("AWAITING_PAYMENT", "EXPIRED")], self.now)
        route = "me/demo-reserve"
        with self.problem("login"):
            self.post(self.buyer, route, action="reset", local_demo=True)
        self.login(self.buyer, CLIENT_PHONE)
        self.login(self.other, "+998901112234")
        with self.problem("forbidden"):
            self.post(self.other, route, action="reset", local_demo=True)
        with self.problem("forbidden"):
            self.post(self.buyer, route, action="expire")

        demos = self.get(self.buyer, "me/orders")
        expected = {o["id"]: o["payments"][-1]["status"] for o in demos if o["status"] == "AWAITING_PAYMENT"}
        self.assertCountEqual(expected.values(), ["CREATED", "FAILED"])
        waiting = next(o for o in demos if o["id"] in expected and expected[o["id"]] == "CREATED")
        original_expired = next(o for o in demos if o["status"] == "EXPIRED")
        other = self.order(email=CLIENT_EMAIL, phone=CLIENT_PHONE)
        self.event(waiting, "delay")

        expired = self.post(self.buyer, route, action="expire", local_demo=True)
        self.assertEqual(expired["updated"], 2)
        for order in expired["orders"]:
            if order["id"] in expected:
                self.assertEqual((order["status"], order["reservation"], order["expires"], order["reason"]),
                                 ("EXPIRED", "RELEASED", None, "payment_timeout"))
                self.assertEqual(order["actions"], ["restore"])
            else:
                self.assertEqual(order, other if order["id"] == other["id"] else original_expired)

        self.set_inventory(id="jasmine", stock=2, price=125000)
        with self.problem("stock_changed"):
            self.post(self.buyer, route, action="reset", local_demo=True)
        self.assertEqual(self.get(self.buyer, "me/orders"), expired["orders"])
        self.set_inventory(id="jasmine", stock=5, price=125000)

        reset = self.post(self.buyer, route, action="reset", local_demo=True)
        self.assertEqual(reset["updated"], 2)
        original_payments = {o["id"]: o["payments"][-1]["id"] for o in demos}
        creation_events = {o["id"]: o["history"][0] for o in demos}
        for order in reset["orders"]:
            if order["id"] in expected:
                self.assertEqual((order["status"], order["reservation"], order["expires"], order["reason"]),
                                 ("AWAITING_PAYMENT", "ACTIVE", self.now + RESERVE_SECONDS, ""))
                self.assertIn("pay", order["actions"])
                self.assertEqual(order["payments"][-1]["status"], expected[order["id"]])
                self.assertNotEqual(order["payments"][-1]["id"], original_payments[order["id"]])
                self.assertEqual(order["history"], [creation_events[order["id"]],
                                                    dict(status="AWAITING_PAYMENT", at=self.now, reason="")])
            else:
                self.assertEqual(order, other if order["id"] == other["id"] else original_expired)

        self.now += 8
        orders = self.get(self.buyer, "me/orders")
        self.assertEqual({o["id"]: o["payments"][-1]["status"] for o in orders if o["id"] in expected}, expected)
        with transaction(self.path) as db:
            result = db.execute("SELECT result FROM events WHERE payment=?", (original_payments[waiting["id"]],)).fetchone()
            self.assertEqual(result[0], "rejected")

        repeated_reset = self.post(self.buyer, route, action="reset", local_demo=True)
        history = next(order["history"] for order in repeated_reset["orders"] if order["id"] == waiting["id"])
        self.assertEqual(history, [creation_events[waiting["id"]], dict(status="AWAITING_PAYMENT", at=self.now, reason="")])
        staff_order = self.get(self.staff, f"admin/orders/{waiting['id']}")
        self.assertEqual(staff_order["history"][-1]["previous"], "NEW")

    def test_demo_reserve_reset_reopens_paid_samples_for_another_attempt(self):
        with transaction(self.path) as db:
            load_samples(db, [spec for spec in client_scenarios(self.now)
                              if spec.status in ("AWAITING_PAYMENT", "PAID")], self.now)
        self.login(self.buyer, CLIENT_PHONE)
        fixtures = self.get(self.buyer, "me/orders")
        awaiting = [order for order in fixtures if order["status"] == "AWAITING_PAYMENT"]
        already_paid = next(order for order in fixtures if order["status"] == "PAID")
        self.assertEqual(len(awaiting), 2)

        for order in awaiting:
            attempt = self.post(self.buyer, f'buyer/orders/{order["id"]}/pay', provider="payme")
            self.event(attempt, "success")
        self.now += 2
        paid = {order["id"]: order for order in self.get(self.buyer, "me/orders")}
        self.assertTrue(all(paid[order["id"]]["status"] == "PAID" for order in awaiting))

        completed_id = awaiting[0]["id"]
        for status in ("PROCESSING", "READY", "IN_DELIVERY", "COMPLETED"):
            self.post(self.staff, f"admin/orders/{completed_id}/status", target=status)

        reset = self.post(self.buyer, "me/demo-reserve", local_demo=True, action="reset")
        self.assertEqual(reset["updated"], 2)
        reset_orders = {order["id"]: order for order in reset["orders"]}
        self.assertEqual(reset_orders[already_paid["id"]], paid[already_paid["id"]])
        for original in awaiting:
            oid = original["id"]
            order = reset_orders[oid]
            self.assertEqual((order["status"], order["reservation"], order["expires"]),
                             ("AWAITING_PAYMENT", "ACTIVE", self.now + RESERVE_SECONDS))
            self.assertEqual(order["history"], [original["history"][0],
                                                dict(status="AWAITING_PAYMENT", at=self.now, reason="")])
            self.assertEqual(order["payments"][-2], paid[oid]["payments"][-1])
            attempt = order["payments"][-1]
            self.assertEqual((attempt["provider"], attempt["status"], attempt["paid"]),
                             ("click", original["payments"][-1]["status"], None))
            self.event(self.post(self.buyer, f"buyer/orders/{oid}/pay"), "success")
        with transaction(self.path) as db:
            self.assertEqual(Orders(db).stock()["jasmine"]["stock"], 5)
            self.assertIsNone(db.execute("SELECT 1 FROM exports_1c WHERE order_id=?", (completed_id,)).fetchone())

        self.now += 2
        replayed = {order["id"]: order for order in self.get(self.buyer, "me/orders")}
        self.assertTrue(all(replayed[order["id"]]["status"] == "PAID" for order in awaiting))
        for status in ("PROCESSING", "READY", "IN_DELIVERY", "COMPLETED"):
            self.post(self.staff, f"admin/orders/{completed_id}/status", target=status)
        with transaction(self.path) as db:
            self.assertEqual(Orders(db).stock()["jasmine"]["stock"], 4)

    def test_operator_reset_restores_demo_orders_and_reverses_their_stock_writeoff(self):
        initialize(self.path, [dict(id=f"candle-{n}", sku=f"SKU-{n}", price=125000, stock=12,
                                    labels={"ru": [f"Свеча {n}", "180 г"], "uz": [f"Sham {n}", "180 g"]})
                               for n in range(1, 21)])
        route = "admin/demo-orders/reset"
        query = {"tab": "all", "date": "all"}
        self.assertFalse(self.request(self.staff, "GET", "admin/orders", query=query, local_demo=True)["canResetDemo"])
        self.login(self.buyer, CLIENT_PHONE)
        ordinary = self.order(method=COD, email=CLIENT_EMAIL, phone=CLIENT_PHONE)
        self.assertTrue(seed_demo(self.path, now=self.now))
        view = self.request(self.staff, "GET", "admin/orders", query=query, local_demo=True)
        self.assertTrue(view["canResetDemo"])
        demos = {o["id"]: o for o in view["rows"] if o["id"] != ordinary["id"]}
        stock = self.inventory()
        waiting = next(o for o in demos.values() if o["status"] == "AWAITING_PAYMENT" and o["payments"][-1]["status"] == "CREATED")
        declined = next(o for o in demos.values() if o["status"] == "AWAITING_PAYMENT" and o["payments"][-1]["status"] == "FAILED")
        delivery = next(o for o in demos.values() if o["status"] == "IN_DELIVERY" and o["payments"][-1]["provider"] == COD)
        refund = next(o for o in demos.values() if "refund" in o["actions"])
        new = next(o for o in demos.values() if o["status"] == "NEW")

        self.event(waiting, "delay")
        retry = self.post(self.buyer, f'buyer/orders/{declined["id"]}/pay', provider="payme")
        self.event(retry, "success")
        self.now += 2
        self.post(self.staff, f'admin/orders/{delivery["id"]}/status', target="COMPLETED", method="card")
        self.post(self.staff, f'admin/orders/{refund["id"]}/refund')
        self.post(self.staff, f'admin/orders/{new["id"]}/status', target="PROCESSING", comment="Проверка")
        self.post(self.staff, f'admin/orders/{new["id"]}/assign', assigned="aziza")
        self.post(self.staff, f'admin/orders/{new["id"]}/note', comment="Проверка")
        self.post(self.staff, f'admin/orders/{ordinary["id"]}/note', comment="Другой заказ")
        ordinary_before = self.get(self.staff, f'admin/orders/{ordinary["id"]}')
        with self.problem("operator_login"):
            self.post(self.buyer, route, local_demo=True)
        with self.problem("forbidden"):
            self.post(self.staff, route)

        self.assertEqual(self.post(self.staff, route, local_demo=True)["updated"], 15)
        after = {o["id"]: o for o in self.get(self.staff, "admin/orders", **query)["rows"]}
        self.assertEqual(set(after), {*demos, ordinary["id"]})
        for id_, before in demos.items():
            order = after[id_]
            for name in ("number", "created", "items", "status", "actions", "reservation", "assigned", "note", "reason"):
                self.assertEqual(order[name], before[name], name)
            self.assertEqual(len(order["payments"]), 1)
            self.assertEqual(order["payments"][0]["status"], before["payments"][0]["status"])
            if order["status"] == "AWAITING_PAYMENT":
                self.assertEqual(order["expires"], self.now + RESERVE_SECONDS)
                self.assertEqual(order["payments"][0]["provider"], "click")
                self.assertNotEqual(order["payments"][0]["id"], before["payments"][0]["id"])
            else:
                self.assertEqual(order["history"], before["history"])
        self.assertEqual(self.get(self.staff, f'admin/orders/{ordinary["id"]}'), ordinary_before)
        self.assertEqual(self.inventory(), stock)
        self.now += 8
        self.assertEqual(self.get(self.staff, f'admin/orders/{waiting["id"]}')["status"], "AWAITING_PAYMENT")
        with transaction(self.path) as db:
            self.assertEqual(db.execute("SELECT result FROM events WHERE payment=?", (waiting["payments"][0]["id"],)).fetchone()[0], "rejected")
            self.assertIsNone(db.execute("SELECT 1 FROM exports_1c WHERE order_id=?", (delivery["id"],)).fetchone())
        self.assertEqual(self.post(self.staff, route, local_demo=True)["updated"], 15)
        self.assertEqual(self.inventory(), stock)

        completed_id = next(o["id"] for o in demos.values() if o["status"] == "COMPLETED")
        cancelled_id = next(o["id"] for o in demos.values()
                            if o["status"] == "CANCELLED" and o["payments"][-1]["status"] == "FAILED")
        self.now += 86400
        self.assertEqual(self.post(self.staff, route, local_demo=True)["updated"], 15)
        for tab, expected in (("done", completed_id), ("closed", cancelled_id)):
            today = self.get(self.staff, "admin/orders", tab=tab, date="today")["rows"]
            self.assertEqual([o["id"] for o in today], [expected])
            self.assertEqual(today[0]["history"][0]["at"], today[0]["created"])
            self.assertLessEqual(today[0]["history"][-1]["at"], self.now)

        self.post(self.staff, f'admin/orders/{new["id"]}/cancel', reason="customer_request")
        item = self.inventory()[new["items"][0]["id"]]
        self.set_inventory(id=item["id"], price=item["price"], stock=item["stock"] - item["available"])
        orders_before_failure = self.get(self.staff, "admin/orders", **query)["rows"]
        stock_before_failure = self.inventory()
        with self.problem("stock_changed"):
            self.post(self.staff, route, local_demo=True)
        self.assertEqual(self.get(self.staff, "admin/orders", **query)["rows"], orders_before_failure)
        self.assertEqual(self.inventory(), stock_before_failure)

    def test_demo_client_scenarios_cover_order_and_payment_states_and_refresh_expired_samples(self):
        initialize(self.path, [dict(id=f"candle-{n}", sku=f"SKU-{n}", price=100000 + n * 5000, stock=12,
                                    labels={"ru": [f"Свеча {n}", "180 г"], "uz": [f"Sham {n}", "180 g"]})
                               for n in range(1, 25)])
        self.assertTrue(seed_demo(self.path, now=self.now))
        self.post(self.buyer, "auth/code", phone=CLIENT_PHONE, local_demo=True)
        self.post(self.buyer, "auth/verify", phone=CLIENT_PHONE, code="123456", local_demo=True)
        original = {order["id"]: order["status"] for order in self.get(self.buyer, "me/orders")}
        key = CLIENT_FIXTURE + "-paid-payme-pickup"
        with transaction(self.path) as db:
            load_samples(db, [SampleOrder(0, self.now - 3600, "PAID", "pickup", "payme", key=key)], self.now)
            duplicate_id = db.execute("SELECT id FROM orders WHERE request_key=?", (key,)).fetchone()[0]
        self.assertIn(duplicate_id, {o["id"] for o in self.get(self.buyer, "me/orders")})

        self.assertTrue(seed_demo(self.path, now=self.now))
        orders = self.get(self.buyer, "me/orders")
        self.assertEqual(len(orders), 13)
        self.assertEqual({order["id"]: order["status"] for order in orders if order["id"] in original}, original)
        self.assertEqual({o["status"] for o in orders}, {"NEW", "AWAITING_PAYMENT", "PAID", "PROCESSING", "READY",
                                                        "IN_DELIVERY", "COMPLETED", "CANCELLED", "EXPIRED"})
        awaiting = [o for o in orders if o["status"] == "AWAITING_PAYMENT"]
        self.assertCountEqual([o["payments"][-1]["status"] for o in awaiting], ["CREATED", "FAILED"])
        self.assertTrue(all("pay" in o["actions"] and o["expires"] > self.now for o in awaiting))
        cancellations = [o for o in orders if o["status"] == "CANCELLED"]
        self.assertCountEqual([o["payments"][-1]["status"] for o in cancellations], ["FAILED", "PAID", "REFUNDED"])
        self.assertTrue(all("restore" in o["actions"] for o in orders if o["status"] == "EXPIRED"))
        with self.problem("missing"):
            self.get(self.buyer, f"me/orders/{duplicate_id}")
        queue = self.get(self.staff, "admin/orders", q=CLIENT_EMAIL, date="all", tab="all")["rows"]
        self.assertEqual({o["id"] for o in queue}, {o["id"] for o in orders})
        self.assertEqual({(o["delivery"]["method"], o["actions"][0]) for o in queue if o["status"] == "READY"},
                         {("courier", "IN_DELIVERY"), ("pickup", "COMPLETED")})
        with transaction(self.path) as db:
            row = db.execute("SELECT archived, status FROM orders WHERE id=?", (duplicate_id,)).fetchone()
            self.assertEqual(tuple(row), (1, "PAID"))
            item = db.execute("SELECT item FROM reservations WHERE order_id=? LIMIT 1", (duplicate_id,)).fetchone()[0]
            active_held = db.execute("""SELECT COALESCE(SUM(qty),0) FROM reservations r JOIN orders o ON o.id=r.order_id
                                        WHERE r.item=? AND r.status IN ('ACTIVE','CONFIRMED') AND o.archived=0""",
                                     (item,)).fetchone()[0]
            inventory = Orders(db).stock()[item]
            self.assertEqual(inventory["available"], inventory["stock"] - active_held)
        self.set_inventory(id=item, stock=active_held, price=inventory["price"])
        self.assertFalse(seed_demo(self.path, now=self.now))

        self.now += RESERVE_SECONDS + 1
        self.assertTrue(seed_demo(self.path, now=self.now))
        refreshed = {o["id"]: o for o in self.get(self.buyer, "me/orders")}
        self.assertEqual(len(refreshed), 13)
        self.assertTrue(all(o["id"] not in refreshed for o in awaiting))
        self.assertEqual(sum(o["status"] == "AWAITING_PAYMENT" for o in refreshed.values()), 2)
        self.assertFalse(seed_demo(self.path, now=self.now))

    def test_customer_cart_persists_across_devices_and_logout(self):
        self.post(self.buyer, "cart", id="jasmine", qty=2)
        self.login(self.buyer, "+998901234567")
        self.now += 61
        self.post(self.other, "cart", id="jasmine", qty=1)
        self.login(self.other, "+998901234567")
        self.assertEqual(self.get(self.other,"state")["cart"]["count"], 3)
        self.post(self.other, "auth/profile", name="Ирина Ильина", phone="+998901234567")
        self.assertEqual(self.get(self.buyer,"state")["profile"]["name"], "Ирина Ильина")
        self.post(self.other, "auth/logout")
        with self.problem("login"):
            self.get(self.other,"me/orders")
        self.assertEqual(self.get(self.buyer,"state")["cart"]["count"], 3)

    def test_checkout_and_profile_preserve_compound_given_names_and_surnames(self):
        data = self.draft(method=COD)
        del data["name"]
        parts = dict(firstName="Анна Мария", lastName="де ла Крус")
        order = self.post(self.buyer, "orders", **data, **parts)
        self.assertEqual(order["name"], "Анна Мария де ла Крус")
        self.login(self.buyer, order["phone"])
        profile = self.get(self.buyer, "state")["profile"]
        self.assertEqual({key: profile[key] for key in parts}, parts)

        changed = dict(firstName="Анна Мария", lastName="Дюпон Мартен")
        self.post(self.buyer, "auth/profile", phone=profile["phone"], **changed)
        updated = self.get(self.buyer, "state")["profile"]
        self.assertEqual({key: updated[key] for key in changed}, changed)
        self.assertEqual(updated["name"], "Анна Мария Дюпон Мартен")
        self.assertEqual(self.get(self.buyer, f'me/orders/{order["id"]}')["name"], order["name"])
        with self.problem("validation"):
            self.post(self.buyer, "auth/profile", firstName="А" * 50, lastName="Б" * 50, phone=profile["phone"])

    def test_tariff_threshold_immutable_order_and_filtered_excel(self):
        o = self.order(method=COD)
        with transaction(self.path) as db:
            db.execute("UPDATE tariffs SET threshold=125000 WHERE id=1")
        data = self.draft(method=COD,who=self.other,email="another@example.test")
        other = self.post(self.other,"orders",**{**data, "fee":0})
        self.assertEqual((o["fee"], other["fee"]), (25000,0))
        result = self.get(self.staff,"admin/orders", q=o["email"],tab="new",payment=COD,delivery="courier")
        self.assertEqual([r["id"] for r in result["rows"]], [o["id"]])
        self.assertEqual(result["counts"]["new"], 1)
        book = self.get(self.staff,"admin/export",q=o["email"])
        with ZipFile(BytesIO(book)) as z:
            xml = z.read("xl/worksheets/sheet1.xml")
            ElementTree.fromstring(xml)
            self.assertIn(o["number"].encode(),xml)
            self.assertNotIn(other["number"].encode(),xml)

    def test_operator_date_presets_and_period_filter_the_queue_and_export(self):
        now = int(datetime(2027, 2, 28, 21, tzinfo=timezone.utc).timestamp())
        orders = {}
        for days_ago in (30, 29, 6, 1, 0):
            self.now = now - days_ago * 86400
            orders[days_ago] = self.order(method=COD, delivery="pickup")

        expected = {"today": (0,), "yesterday": (1,), "week": (0, 1, 6),
                    "month": (0, 1, 6, 29), "all": (0, 1, 6, 29, 30)}
        self.assertEqual(self.get(self.staff, "admin/orders", tab="all"),
                         self.get(self.staff, "admin/orders", tab="all", date="all"))
        for preset, offsets in expected.items():
            with self.subTest(preset=preset):
                result = self.get(self.staff, "admin/orders", date=preset, tab="all")
                self.assertEqual(result["today"], "2027-03-01")
                self.assertEqual([o["id"] for o in result["rows"]], [orders[n]["id"] for n in offsets])

        dates = {"from": "2027-01-31", "to": "2027-02-23"}
        for preset in ({}, {"date": "period"}):
            result = self.get(self.staff, "admin/orders", tab="all", **dates, **preset)
            self.assertEqual([o["id"] for o in result["rows"]], [orders[6]["id"], orders[29]["id"]])
        book = self.get(self.staff, "admin/export", date="period", tab="all", **dates)
        with ZipFile(BytesIO(book)) as archive:
            sheet = archive.read("xl/worksheets/sheet1.xml")
        for offset, order in orders.items():
            self.assertEqual(order["number"].encode() in sheet, offset in (6, 29))

    def test_customer_cancel_before_online_payment_and_recover_own_submission(self):
        data = self.draft()
        order = self.post(self.buyer, "orders", **data)
        self.assertEqual(self.get(self.buyer, "buyer/receipt", key=data["key"])["order"]["id"], order["id"])
        self.assertIsNone(self.get(self.other, "buyer/receipt", key=data["key"])["order"])
        self.login(self.buyer, order["phone"])
        cancelled = self.post(self.buyer, f'buyer/orders/{order["id"]}/cancel')
        self.assertEqual((cancelled["status"], cancelled["reason"], cancelled["reservation"]),
                         ("CANCELLED", "customer_request", "RELEASED"))
        with self.problem("transition"):
            self.event(order, "success")
        self.assertEqual(self.mail(order["email"])[0]["kind"], "cancel")

    def test_failed_attempt_switch_to_cod_and_refusal_at_delivery(self):
        order = self.order()
        self.event(order, "failure")
        self.now += 2
        oid = order["id"]
        cod = self.post(self.buyer, f"buyer/orders/{oid}/cod")
        self.assertEqual((cod["expires"], cod["reservation"], cod["status"]), (None, "CONFIRMED", "NEW"))
        self.now += 2 * RESERVE_SECONDS
        route = f"admin/orders/{oid}"
        for status in ("PROCESSING", "READY", "IN_DELIVERY"):
            self.post(self.staff, route + "/status", target=status)
        with self.problem("validation"):
            self.post(self.staff, route + "/cancel", reason="no_contact")
        refused = self.post(self.staff, route + "/cancel", reason="delivery_refused")
        self.assertEqual((refused["payments"][-1]["status"], refused["reservation"]), ("FAILED", "RELEASED"))
        self.assertEqual(self.get(self.buyer, "state")["inventory"]["jasmine"]["available"], 5)

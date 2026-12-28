"""Seed a reusable set of local Durance customer and operator scenarios."""

from collections import Counter
from dataclasses import dataclass
from datetime import datetime
import json
import time

from .admin import TASHKENT
from .orders import Orders, new_payment
from .store import (CLIENT_EMAIL, CLIENT_PHONE, COD, DEMO_OPERATORS, MINUTE, RESERVE_SECONDS,
                    TERMINAL, Problem, delivery_price, transaction)


OPERATOR_EMAIL = "operator1@test.com"
LEGACY_FIXTURE = "durance-orders-v1"
OPERATOR_FIXTURE = "durance-operator-scenarios-v1"
CLIENT_FIXTURE = "durance-client-scenarios-v1"
DAY = 24 * 60 * MINUTE

NAMES = (
    ("Мадина", "Рахимова"),
    ("Акмал", "Усманов"), ("Сабина", "Исмаилова"), ("Джамшид", "Нурматов"),
    ("Нигора", "Абдуллаева"), ("Рустам", "Юсупов"), ("Ситора", "Махмудова"),
    ("Фарход", "Назаров"), ("Дильноза", "Хасанова"), ("Азиз", "Саидов"),
    ("Шахноза", "Хакимова"), ("Бахтиёр", "Ахмедов"), ("Малика", "Зиёева"),
    ("Камол", "Рахматов"), ("Гульнора", "Каримова"), ("Анвар", "Ибрагимов"),
    ("Зухра", "Турсунова"), ("Сардор", "Валиев"), ("Лола", "Мирзаева"),
    ("Улугбек", "Собиров"), ("Раиса", "Пак"), ("Павел", "Ли"),
    ("Виктория", "Ким"), ("Отабек", "Ниязов"), ("Муяссар", "Рустамова"),
    ("Ильхом", "Шарипов"), ("Рано", "Хамидова"), ("Санжар", "Муратов"),
    ("Нодира", "Акбарова"), ("Аббос", "Тохиров"), ("Феруза", "Султанова"),
)
STREETS = ("ул. Нукусская", "ул. Шота Руставели", "ул. Айбека", "пр. Амира Темура",
           "ул. Афросиаб", "ул. Себзар", "пр. Бунёдкор", "ул. Паркентская")


@dataclass(frozen=True)
class SampleOrder:
    customer: int
    created: int
    status: str
    delivery: str
    provider: str
    key: str = ""
    payment_outcome: str = "success"
    cancel_reason: str = "customer_request"
    refund: bool = True
    before_cancel: str = ""


def demo_day_start(now):
    return int(datetime.fromtimestamp(now, TASHKENT).replace(hour=0, minute=0, second=0).timestamp())


def operator_scenarios(now):
    today = demo_day_start(now)
    return [
        SampleOrder(0, max(today, now - 60 * MINUTE), "COMPLETED", "courier", COD, key=f"{OPERATOR_FIXTURE}-completed"),
        SampleOrder(0, now - DAY, "IN_DELIVERY", "courier", "payme", key=f"{OPERATOR_FIXTURE}-delivery-paid"),
        SampleOrder(1, now - 55 * MINUTE, "IN_DELIVERY", "courier", COD, key=f"{OPERATOR_FIXTURE}-delivery-collect"),
        SampleOrder(12, now - 50 * MINUTE, "READY", "pickup", "payme", key=f"{OPERATOR_FIXTURE}-pickup-paid"),
        SampleOrder(0, max(today, now - 7 * MINUTE), "NEW", "courier", COD, key=f"{OPERATOR_FIXTURE}-new"),
    ]


def client_scenarios(now):
    orders = []

    def add(key, status, delivery, provider, *, created=None, **options):
        if status == "AWAITING_PAYMENT":
            age = 2 * MINUTE if options.get("payment_outcome") == "failure" else 20
        elif status in ("COMPLETED", "CANCELLED", "EXPIRED"):
            age = (1 + len(orders) % 12) * DAY
        else:
            age = (45 + len(orders)) * MINUTE
        orders.append(SampleOrder(0, now - age if created is None else created, status, delivery, provider,
                                  key=f"{CLIENT_FIXTURE}-{key}", **options))

    add("waiting-click-courier", "AWAITING_PAYMENT", "courier", "click", payment_outcome="pending")
    add("declined-click-courier", "AWAITING_PAYMENT", "courier", "click", payment_outcome="failure")
    add("paid-click-courier", "PAID", "courier", "click")
    add("processing-click-courier", "PROCESSING", "courier", "click")
    add("ready-click-courier", "READY", "courier", "click")
    add("ready-cash_on_delivery-pickup", "READY", "pickup", COD)
    add("expired-click-courier", "EXPIRED", "courier", "click")
    add("cancelled-request", "CANCELLED", "pickup", COD, created=max(demo_day_start(now), now - 48 * MINUTE))
    add("refund-due-click", "CANCELLED", "courier", "click", cancel_reason="other", refund=False)
    add("refunded-delivery-refused", "CANCELLED", "courier", "payme", before_cancel="IN_DELIVERY",
        cancel_reason="delivery_refused")
    return sorted(orders, key=lambda order: order.created)


def customer_contacts(index):
    first, last = NAMES[index]
    return dict(email=CLIENT_EMAIL if index == 0 else f"client{index + 1:02d}@example.test",
                firstName=first, lastName=last, phone=CLIENT_PHONE if index == 0 else f"+99800000{101 + index:04d}")


def order_sample(buyer, operator, spec, tariffs, number, now):
    buyer.now = spec.created
    available = [item for item in buyer.stock().values() if item["available"] > 0]
    if not available:
        raise RuntimeError("Для примера заказа нужен хотя бы один доступный товар.")
    offset = number * 5 % len(available)
    size = min(1 + number % 3, len(available))
    for index in range(size):
        item = available[(offset + index) % len(available)]
        buyer.change_cart(dict(id=item["id"], qty=min(item["available"], 2 if index == 0 and number % 4 == 0 else 1)))
    cart = buyer.cart()
    options = tariffs[spec.delivery]
    delivery = options[(spec.customer + number) % len(options)]
    street = STREETS[spec.customer % len(STREETS)]
    order = buyer.create(dict(
        **customer_contacts(spec.customer), key=spec.key or f"{LEGACY_FIXTURE}-{number}", offer=True, privacy=True,
        payment=spec.provider, delivery=spec.delivery, tariff=delivery["id"], lines=cart["lines"],
        fee=delivery_price(delivery, cart["amount"]), address=f"{street}, {27 + spec.customer}",
        apartment=str(12 + spec.customer % 20),
    ))
    oid = order["id"]
    pay = order["payments"][-1]
    if spec.provider != COD and spec.payment_outcome != "pending":
        payment = dict(payment=pay["id"], provider=pay["provider"], amount=pay["amount"])
        if spec.status == "EXPIRED":
            buyer.now = spec.created + RESERVE_SECONDS
            buyer.buyer_action(oid, "expire", payment)
        else:
            buyer.buyer_action(oid, "provider", dict(payment, outcome=spec.payment_outcome))
            buyer.now = min(now, spec.created + 2 * MINUTE)
            event = buyer.db.execute("SELECT * FROM events WHERE payment=?", (pay["id"],)).fetchone()
            buyer.provider_event(event)

    # The fixture starts with an owner, before any interactive reassignment.
    order = buyer.get(oid, "system")
    order.update(guest=False, assigned=operator.operator)
    buyer.save(order)
    operator.now = min(now, spec.created + 4 * MINUTE)
    target = spec.before_cancel if spec.status == "CANCELLED" else spec.status
    steps = [("PROCESSING", 6), ("READY", 14)]
    if spec.delivery == "courier":
        steps.append(("IN_DELIVERY", 25))
    steps.append(("COMPLETED", 40))
    if target in dict(steps):
        for step, minutes in steps:
            operator.now = min(now, spec.created + minutes * MINUTE)
            operator.staff_action(oid, "status", {
                "target": step,
                "method": "card" if number % 2 else "cash",
            })
            if step == target:
                break
    if spec.status == "CANCELLED":
        operator.now = min(now, max(operator.now, spec.created + 44 * MINUTE))
        operator.staff_action(oid, "cancel", {
            "reason": spec.cancel_reason, "refund": spec.refund,
            "comment": "Клиент попросил перенести покупку." if spec.cancel_reason == "other" else "",
        })

    if spec.status == "COMPLETED":
        # The current stock already represents the inventory after this historical sale.
        buyer.db.executemany("UPDATE inventory SET stock=stock+? WHERE id=?",
                             [(item["qty"], item["id"]) for item in order["items"]])


def load_samples(db, samples, now):
    buyer = Orders(db, now=now)
    buyer.ensure_device()
    operator = Orders(db, now=now)
    operator.operator = DEMO_OPERATORS[OPERATOR_EMAIL]
    active_tariffs = buyer.tariffs()
    tariffs = {method: [tariff for tariff in active_tariffs if tariff["method"] == method]
               for method in ("courier", "pickup")}
    try:
        for number, spec in enumerate(samples, 1):
            # An operator may have removed the last boutique since the previous seed.
            if not tariffs[spec.delivery]:
                continue
            order_sample(buyer, operator, spec, tariffs, number, now)
    except Problem as error:
        # A failed sample must roll back the entire fixture, even for retryable checkout errors.
        raise RuntimeError(f"Не удалось загрузить демо-заказы ({error.code}).") from error
    db.execute("DELETE FROM devices WHERE id=?", (buyer.device,))


def archive_legacy_orders(db, samples):
    legacy_key = LEGACY_FIXTURE + "-%"
    examples = {}
    for row in db.execute("SELECT id, data FROM orders WHERE archived=0 AND request_key LIKE ? ORDER BY id",
                          (legacy_key,)):
        order = json.loads(row["data"])
        key = (order["phone"], order["status"], order["delivery"]["method"], order["payments"][-1]["provider"] == COD)
        examples[key] = row["id"]
    active_keys = {row[0] for row in db.execute("SELECT request_key FROM orders WHERE archived=0 AND request_key LIKE ?",
                                               (OPERATOR_FIXTURE + "-%",))}
    adopted = []
    for spec in samples:
        key = (customer_contacts(spec.customer)["phone"], spec.status, spec.delivery, spec.provider == COD)
        if spec.key not in active_keys and key in examples:
            adopted.append((spec.key, examples[key]))
    db.executemany("UPDATE orders SET request_key=? WHERE id=?", adopted)
    removed = db.execute("UPDATE orders SET archived=1 WHERE archived=0 AND request_key LIKE ?", (legacy_key,)).rowcount
    return bool(adopted or removed)


def sample_payment_status(spec):
    if spec.status == "AWAITING_PAYMENT":
        return "FAILED" if spec.payment_outcome == "failure" else "CREATED"
    if spec.status == "EXPIRED" or (spec.status == "CANCELLED" and spec.provider == COD):
        return "FAILED"
    if spec.status == "CANCELLED" and spec.refund:
        return "REFUNDED"
    if spec.provider == COD and spec.status != "COMPLETED":
        return "CREATED"
    return "PAID"


def matches_sample(order, spec, now):
    if order["status"] != spec.status:
        return False
    pay = order["payments"][-1]
    if spec.status == "AWAITING_PAYMENT":
        return ((order["expires"] or 0) > now and pay["status"] == sample_payment_status(spec)
                and pay["provider"] == spec.provider)
    if spec.status == "CANCELLED":
        return pay["status"] == sample_payment_status(spec)
    if spec.status in ("READY", "IN_DELIVERY"):
        return order["delivery"]["method"] == spec.delivery and (pay["provider"] == COD) == (spec.provider == COD)
    return True


def date_sample_for_today(order, spec, now):
    today = demo_day_start(now)
    if spec.status not in TERMINAL or spec.created < today or order["created"] >= today:
        return False
    offset = spec.created - order["created"]

    def shift_dates(record, fields):
        for field in fields:
            if record.get(field) is not None:
                record[field] = min(record[field] + offset, now)

    shift_dates(order, ("created", "updated", "offerAt", "privacyAt"))
    for event in order["history"]:
        shift_dates(event, ("at",))
    for payment in order["payments"]:
        shift_dates(payment, ("created", "paid", "refunded"))
    return True


def sync_order_samples(db, samples, now):
    shop = Orders(db, now=now)
    missing = {spec.key: spec for spec in samples}
    archive = []
    moved = False
    for row in db.execute("""SELECT id, request_key, data FROM orders WHERE archived=0
                             AND (request_key LIKE ? OR request_key LIKE ?) ORDER BY id DESC""",
                          (CLIENT_FIXTURE + "-%", OPERATOR_FIXTURE + "-%")):
        key = row["request_key"]
        spec = missing.get(key)
        order = json.loads(row["data"]) if spec else None
        if spec and matches_sample(order, spec, now):
            del missing[key]
            if date_sample_for_today(order, spec, now):
                shop.save(order)
                moved = True
        else:
            archive.append((row["id"],))
    # Keep the old samples and their histories available in the archive.
    db.executemany("UPDATE orders SET archived=1 WHERE id=?", archive)
    if missing:
        load_samples(db, missing.values(), now)
    return bool(archive or missing or moved)


def seed_demo(path, now=None):
    now = int(time.time()) if now is None else now
    with transaction(path) as db:
        for index in range(len(NAMES)):
            contact = customer_contacts(index)
            db.execute("""INSERT INTO customers (email,name,phone,first_name,last_name)
                          VALUES (:email,:name,:phone,:firstName,:lastName)
                          ON CONFLICT(phone) DO UPDATE SET name=excluded.name, email=excluded.email,
                              first_name=excluded.first_name, last_name=excluded.last_name
                          WHERE COALESCE(customers.name, '') = ''""",
                       dict(contact, name=f"{contact['firstName']} {contact['lastName']}"))
        operator_samples = operator_scenarios(now)
        migrated = archive_legacy_orders(db, operator_samples)
        updated_orders = sync_order_samples(db, operator_samples + client_scenarios(now), now)
        return migrated or updated_orders


def undo_sample_completion(shop, order):
    if order["reservation"] != "WRITTEN_OFF":
        return
    shop.db.executemany("UPDATE inventory SET stock=stock+? WHERE id=?",
                        [(item["qty"], item["id"]) for item in order["items"]])
    shop.db.execute("DELETE FROM exports_1c WHERE order_id=?", (order["id"],))


def reset_client_payment(shop, order, spec, *, keep_payment_history=True):
    if order["reservation"] == "RELEASED":
        stock = shop.stock()
        if any(stock[item["id"]]["available"] < item["qty"] for item in order["items"]):
            raise Problem("stock_changed", 409)
    else:
        undo_sample_completion(shop, order)

    shop.reservation(order, "ACTIVE")
    # Keep the original creation entry and start a fresh timeline for this demo run.
    order["history"] = order["history"][:1]
    order["note"] = ""
    order["status"] = order["history"][0]["status"]
    shop.status(order, spec.status, "system")
    if order["payments"][-1]["status"] == "CREATED":
        order["payments"][-1]["status"] = "FAILED"
    payment = new_payment(spec.provider, order["total"], shop.now)
    payment["status"] = sample_payment_status(spec)
    order["payments"] = order["payments"] + [payment] if keep_payment_history else [payment]
    order.update(expires=shop.now + RESERVE_SECONDS, updated=shop.now)
    shop.save(order)


def change_client_reserve(shop, action):
    shop.require_customer()
    if shop.customer != CLIENT_PHONE:
        raise Problem("forbidden", 403)
    if action not in ("reset", "expire"):
        raise Problem("validation")

    updated = 0
    for spec in client_scenarios(shop.now):
        if spec.status != "AWAITING_PAYMENT":
            continue
        row = shop.db.execute("""SELECT data FROM orders WHERE customer=? AND request_key=? AND archived=0
                                 ORDER BY id DESC LIMIT 1""", (shop.customer, spec.key)).fetchone()
        if not row:
            continue
        order = json.loads(row["data"])
        if action == "expire":
            if order["status"] != "AWAITING_PAYMENT":
                continue
            order["expires"] = shop.now
            shop.expire(order)
        else:
            reset_client_payment(shop, order, spec)
        updated += 1
    return dict(orders=shop.mine(), updated=updated, now=shop.now)


def operator_demo_orders(shop):
    specs = {spec.key: spec for spec in operator_scenarios(shop.now) + client_scenarios(shop.now)}
    samples = []
    for row in shop.db.execute("""SELECT request_key, customer, data FROM orders WHERE archived=0
                                  AND (request_key LIKE ? OR request_key LIKE ?)""",
                               (OPERATOR_FIXTURE + "-%", CLIENT_FIXTURE + "-%")):
        spec = specs.get(row["request_key"])
        if spec and row["customer"] == customer_contacts(spec.customer)["phone"]:
            samples.append((spec, row["data"]))
    return samples


def restore_order_sample(shop, order, spec):
    order.update(assigned=DEMO_OPERATORS[OPERATOR_EMAIL], note="")
    if spec.status == "AWAITING_PAYMENT":
        reset_client_payment(shop, order, spec, keep_payment_history=False)
        return

    initial = next((index for index, event in enumerate(order["history"]) if event.get("status") == spec.status), None)
    if initial is None:
        raise Problem("transition", 409)
    order["history"] = order["history"][:initial + 1]
    event = order["history"][-1]
    order.update(status=spec.status, reason=event["reason"], updated=event["at"])

    pay = order["payments"][-1]
    pay["status"] = sample_payment_status(spec)
    if pay["status"] == "CREATED":
        pay.update(paid=None, method=None, txn=None)
    if pay["status"] != "REFUNDED":
        pay.pop("refunded", None)
    order["payments"] = [pay]
    reservation = {"COMPLETED": "WRITTEN_OFF", "CANCELLED": "RELEASED", "EXPIRED": "RELEASED"}
    shop.reservation(order, reservation.get(spec.status, "CONFIRMED"))
    date_sample_for_today(order, spec, shop.now)
    shop.save(order)


def reset_operator_demo(shop):
    shop.require_operator()
    samples = [(spec, json.loads(data)) for spec, data in operator_demo_orders(shop)]
    required = Counter()
    for spec, order in samples:
        if spec.status == "COMPLETED":
            continue
        undo_sample_completion(shop, order)
        shop.reservation(order, "RELEASED")
        if spec.status not in TERMINAL:
            for item in order["items"]:
                required[item["id"]] += item["qty"]

    # Check all reserves together after releasing the demo orders' previous holds.
    stock = shop.stock()
    if any(stock.get(item, {}).get("available", 0) < qty for item, qty in required.items()):
        raise Problem("stock_changed", 409)
    for spec, order in samples:
        restore_order_sample(shop, order, spec)
    return dict(updated=len(samples), now=shop.now)

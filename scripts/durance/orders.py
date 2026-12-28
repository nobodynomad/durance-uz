"""One order aggregate shared by the buyer, provider adapter and operator."""
import json
import secrets

from .store import (COD, ONLINE, OPERATORS, PICKUP, REASONS, RESERVE_SECONDS, TERMINAL,
                    Problem, Shop, contact_fields, delivery_price, dump, email_field, string)


def new_payment(provider, amount, now):
    return dict(id=secrets.token_urlsafe(16), provider=provider, amount=amount, status="CREATED",
                created=now, txn=None, paid=None, method=None)


def actions(order, staff=False):
    status = order["status"]
    if status in TERMINAL:
        if staff and status == "CANCELLED" and order["payments"][-1]["status"] == "PAID":
            return ["refund"]
        return ["restore"] if not staff and status == "EXPIRED" else []
    awaiting = status == "AWAITING_PAYMENT" or (status == "NEW" and order["payments"][-1]["provider"] in ONLINE)
    if not staff:
        return ["pay", "cancel"] if awaiting else ["cancel"] if status == "NEW" else []
    if awaiting:
        return ["cancel"]
    next_status = {"NEW": "PROCESSING", "PAID": "PROCESSING", "PROCESSING": "READY",
                   "READY": "COMPLETED" if order["delivery"]["method"] == "pickup" else "IN_DELIVERY",
                   "IN_DELIVERY": "COMPLETED"}.get(status)
    return ([next_status] if next_status else []) + ["cancel"]


class Orders(Shop):
    def save(self, order):
        self.db.execute("UPDATE orders SET status=?,expires=?,data=? WHERE id=?",
                        (order["status"], order["expires"], dump(order), order["id"]))

    def get(self, order_id, access):
        row = self.db.execute("SELECT * FROM orders WHERE id=? AND archived=0", (order_id,)).fetchone()
        if access == "staff":
            self.require_operator()
        if access == "customer":
            self.require_customer()
        if not row:
            raise Problem("missing", 404)
        order = json.loads(row["data"])
        if access in ("buyer", "customer"):
            own = self.customer == row["customer"] if self.customer else order["guest"] and self.device == row["device"]
            if not own:
                raise Problem("missing", 404)
        # Older orders only kept the text of the last standalone note.
        if access == "staff" and order.get("note") and not any(e.get("kind") == "note" for e in order["history"]):
            order["history"].append(dict(kind="note", actor=None, at=None, comment=order["note"]))
        return order

    def status(self, order, target, actor, reason="", comment=""):
        order["history"].append(dict(previous=order["status"], status=target, at=self.now, actor=actor,
                                     reason=reason, comment=comment))
        order.update(status=target, reason=reason, updated=self.now)

    def assign(self, order, operator):
        if operator is not None and (not isinstance(operator, str) or operator not in OPERATORS):
            raise Problem("validation", field="assigned")
        if order["assigned"] == operator:
            return
        order["history"].append(dict(kind="assignment", at=self.now, actor=self.operator,
                                     previousAssigned=order["assigned"], assigned=operator))
        order["assigned"] = operator

    def notify(self, order, kind):
        payload = {k: order[k] for k in ("id", "number", "status", "reason", "delivery", "amount", "fee", "total", "items")}
        pay = order["payments"][-1]
        payload.update(provider=pay["provider"], paymentStatus=pay["status"])
        device = self.db.execute("SELECT device FROM orders WHERE id=?", (order["id"],)).fetchone()[0]
        self.notify_recipient(kind, order["email"] or order["phone"], payload, device)

    def reservation(self, order, state):
        self.db.execute("UPDATE reservations SET status=? WHERE order_id=?", (state, order["id"]))
        order["reservation"], order["expires"] = state, None

    def create(self, data):
        key = string(data, "key", 100, 8)
        row = self.db.execute("SELECT id FROM orders WHERE device=? AND request_key=?", (self.device, key)).fetchone()
        if row:
            return self.public(self.get(row[0], "buyer"))
        email = email_field(data)
        name, phone, first_name, last_name = contact_fields(data)
        if self.customer and phone != self.customer:
            raise Problem("validation", field="phone")
        method = data.get("payment")
        if method not in (*ONLINE, COD):
            raise Problem("validation", field="payment")
        if data.get("offer") is not True or data.get("privacy") is not True:
            raise Problem("validation", field="consent")
        stock = self.stock()
        cart = self.cart(stock)
        lines = [line for line in cart["lines"] if line["available"]]
        expected = data.get("lines")
        if not isinstance(expected, list) or not all(isinstance(line, dict) for line in expected):
            raise Problem("validation", field="lines")
        if not lines or [(x["id"], x["qty"]) for x in lines] != [(x.get("id"), x.get("qty")) for x in expected]:
            raise Problem("stock_changed", 409, keep_changes=True, cart=cart)
        delivery = next((t for t in self.tariffs() if t["id"] == data.get("tariff") and t["method"] == data.get("delivery")), None)
        if not delivery:
            raise Problem("tariff_changed", 409, tariffs=self.tariffs(), cart=cart)
        fee = delivery_price(delivery, cart["amount"])
        if fee != data.get("fee") or any(a["price"] != b.get("price") for a, b in zip(lines, expected)):
            raise Problem("price_changed", 409, keep_changes=True, cart=cart, tariffs=self.tariffs(), fee=fee)
        courier = delivery["method"] == "courier"
        pickup = PICKUP if courier else dict(ru=delivery["address"], uz=delivery["address_uz"])
        address = string(data, "address", 200, 1) if courier else ""
        apartment = string(data, "apartment", 20) if courier else ""
        landmark = string(data, "landmark", 200) if courier else ""
        comment = string(data, "comment", 500)
        self.db.execute("""INSERT OR IGNORE INTO customers (email,name,phone,first_name,last_name) VALUES (?,?,?,?,?)""",
                        (email, name, phone, first_name, last_name))
        if self.customer:
            self.db.execute("""UPDATE customers SET name=?, email=?, first_name=?, last_name=?
                               WHERE phone=? AND name=''""", (name, email, first_name, last_name, phone))
        item_rows = []
        for line in lines:
            item = stock[line["id"]]
            item_rows.append(dict(id=item["id"], sku=item["sku"], labels=json.loads(item["labels"]),
                                  qty=line["qty"], price=line["price"], amount=line["qty"] * line["price"]))
        oid = self.db.execute("INSERT INTO orders(customer,device,request_key) VALUES (?,?,?)", (phone, self.device, key)).lastrowid
        total = cart["amount"] + fee
        order = dict(id=oid, number=f"DU-{oid:06d}", created=self.now, guest=not self.customer, name=name, phone=phone,
                     email=email, items=item_rows, delivery=delivery, pickup=pickup, address=address, apartment=apartment,
                     landmark=landmark, comment=comment, offerAt=self.now, privacyAt=self.now, currency="UZS",
                     amount=cart["amount"], fee=fee, total=total, status=None, reason="", history=[],
                     payments=[new_payment(method, total, self.now)], assigned=None, note="",
                     reservation="CONFIRMED" if method == COD else "ACTIVE",
                     expires=None if method == COD else self.now + RESERVE_SECONDS)
        self.status(order, "NEW", "system")
        self.db.executemany("INSERT INTO reservations VALUES (?,?,?,?)",
                            [(oid, x["id"], x["qty"], order["reservation"]) for x in item_rows])
        if method in ONLINE:
            self.status(order, "AWAITING_PAYMENT", "system")
        else:
            self.notify(order, "accepted")
        self.save(order)
        self.db.executemany("DELETE FROM carts WHERE owner=? AND item=?", [(self.owner, x["id"]) for x in item_rows])
        return self.public(order)

    def public(self, order, staff=False):
        result = dict(order, actions=actions(order, staff), now=self.now)
        if not staff:
            for field in ("assigned", "note", "guest"):
                result.pop(field, None)
            result["history"] = [{k: entry[k] for k in ("status", "at", "reason")}
                                 for entry in order["history"] if "status" in entry]
        return result

    def mine(self):
        self.require_customer()
        return [self.public(json.loads(r[0])) for r in self.db.execute(
            "SELECT data FROM orders WHERE customer=? AND archived=0 ORDER BY id DESC", (self.customer,))]

    def expire(self, order):
        if (order["status"] not in ("NEW", "AWAITING_PAYMENT") or order["reservation"] != "ACTIVE"
                or order["expires"] is None or order["expires"] > self.now):
            return
        self.reservation(order, "RELEASED")
        order["payments"][-1]["status"] = "FAILED"
        self.status(order, "EXPIRED", "system", "payment_timeout")
        self.notify(order, "cancel")
        self.save(order)

    def sweep(self):
        for row in self.db.execute("""SELECT data FROM orders WHERE archived=0 AND expires<=?
                                      AND status IN ('NEW','AWAITING_PAYMENT')""", (self.now,)).fetchall():
            self.expire(json.loads(row[0]))
        for event in self.db.execute("""SELECT * FROM events WHERE result IS NULL AND due<=?
                                        AND order_id NOT IN (SELECT id FROM orders WHERE archived=1)
                                        ORDER BY due""", (self.now,)).fetchall():
            self.provider_event(event)

    def provider_event(self, event):
        order = self.get(event["order_id"], "system")
        pay = order["payments"][-1]
        valid = (pay["id"] == event["payment"] and pay["provider"] == event["provider"] and pay["status"] == "CREATED"
                 and order["status"] == "AWAITING_PAYMENT" and order["expires"] > self.now and event["amount"] == order["total"])
        if valid:
            pay["txn"] = pay["provider"].upper() + "-" + pay["id"]
            if event["outcome"] == "success":
                pay.update(status="PAID", paid=self.now)
                self.reservation(order, "CONFIRMED")
                self.status(order, "PAID", pay["provider"])
                self.notify(order, "paid")
            else:
                pay["status"] = "FAILED"
            self.save(order)
        self.db.execute("UPDATE events SET result=? WHERE payment=? AND result IS NULL",
                        ("accepted" if valid else "rejected", event["payment"]))

    def buyer_action(self, oid, action, data):
        order = self.get(oid, "buyer" if action != "cancel" else "customer")
        allowed = actions(order)
        pay = order["payments"][-1]
        if action == "restore" and "restore" in allowed:
            # Keep unrelated purchases and make a repeated restore converge on the same quantities.
            for x in order["items"]:
                self.db.execute("""INSERT INTO carts VALUES (?,?,?,?,NULL,NULL) ON CONFLICT(owner,item)
                    DO UPDATE SET qty=MAX(qty,excluded.qty)""", (self.owner, x["id"], x["qty"], x["price"]))
            return self.state()
        if action == "cancel" and "cancel" in allowed:
            self.cancel(order, "customer", "customer_request")
        elif action == "pay" and "pay" in allowed:
            provider = data.get("provider", pay["provider"])
            if provider not in ONLINE:
                raise Problem("validation", field="payment")
            if order["status"] == "NEW":
                self.status(order, "AWAITING_PAYMENT", "system")
            pending = self.db.execute("SELECT 1 FROM events WHERE payment=? AND result IS NULL", (pay["id"],)).fetchone()
            if pay["status"] != "CREATED" or (provider != pay["provider"] and not pending):
                pay["status"] = "FAILED"
                order["payments"].append(new_payment(provider, order["total"], self.now))
        elif action == "cod" and "pay" in allowed and pay["status"] == "FAILED":
            order["payments"].append(new_payment(COD, order["total"], self.now))
            self.reservation(order, "CONFIRMED")
            self.status(order, "NEW", "customer")
            self.notify(order, "accepted")
        elif action in ("prepare", "provider", "expire") and "pay" in allowed:
            if data.get("payment") != pay["id"] or data.get("provider") != pay["provider"] or data.get("amount") != order["total"]:
                raise Problem("payment_invalid", 409)
            if action == "prepare":
                if pay["status"] != "CREATED":
                    raise Problem("payment_invalid", 409)
                return self.public(order)
            if action == "expire":
                order["expires"] = self.now
                self.expire(order)
            else:
                outcome = data.get("outcome")
                if outcome not in ("success", "failure", "delay") or pay["status"] != "CREATED":
                    raise Problem("transition", 409)
                self.db.execute("INSERT OR IGNORE INTO events VALUES (?,?,?,?,?,?,NULL)", (
                    pay["id"], oid, pay["provider"], order["total"], "failure" if outcome == "failure" else "success",
                    self.now + (8 if outcome == "delay" else 1)))
        else:
            raise Problem("expired" if order["status"] == "EXPIRED" else "transition", 410 if order["status"] == "EXPIRED" else 409)
        self.save(order)
        return self.public(order)

    def cancel(self, order, actor, reason, comment="", refund=False):
        if reason not in REASONS or (reason == "other" and not comment):
            raise Problem("validation", field="comment" if reason == "other" else "reason")
        if order["status"] == "IN_DELIVERY" and reason != "delivery_refused":
            raise Problem("validation", field="reason")
        pay = order["payments"][-1]
        self.reservation(order, "RELEASED")
        if pay["status"] == "PAID" and refund:
            pay.update(status="REFUNDED", refunded=self.now)
        elif pay["status"] == "CREATED":
            pay["status"] = "FAILED"
        self.status(order, "CANCELLED", actor, reason, comment)
        self.notify(order, "cancel")

    def staff_action(self, oid, action, data):
        order = self.get(oid, "staff")
        allowed = actions(order, True)
        pay = order["payments"][-1]
        comment = string(data, "comment", 500, 1 if action == "note" else 0)
        if action == "assign":
            self.assign(order, data.get("assigned"))
        elif action == "note":
            order["history"].append(dict(kind="note", at=self.now, actor=self.operator, comment=comment))
            order["note"] = comment
        elif action == "cancel" and "cancel" in allowed:
            self.cancel(order, self.operator, data.get("reason"), comment, data.get("refund") is True)
        elif action == "refund" and "refund" in allowed:
            pay.update(status="REFUNDED", refunded=self.now)
            self.notify(order, "refund")
        elif action == "status" and data.get("target") in [a for a in allowed if a.isupper()]:
            target = data["target"]
            if target == "PROCESSING" and not order["assigned"]:
                self.assign(order, self.operator)
            if target == "COMPLETED":
                if pay["provider"] == COD:
                    if data.get("method") not in ("cash", "card"):
                        raise Problem("validation", field="method")
                    pay.update(status="PAID", paid=self.now, method=data["method"])
                self.db.executemany("UPDATE inventory SET stock=stock-? WHERE id=?",
                                    [(x["qty"], x["id"]) for x in order["items"]])
                self.reservation(order, "WRITTEN_OFF")
                self.db.execute("INSERT INTO exports_1c VALUES (?,?,?)",
                                (oid, self.now, dump(dict(number=order["number"], items=order["items"], total=order["total"]))))
            self.status(order, target, self.operator, comment=comment)
            self.notify(order, "status")
        else:
            raise Problem("transition", 409)
        self.save(order)
        return self.public(order, True)

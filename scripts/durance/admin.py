from datetime import datetime, timedelta, timezone
from io import BytesIO
import json
import re
from xml.sax.saxutils import escape
from zipfile import ZipFile, ZIP_DEFLATED

from .store import COD, OPERATORS, Problem, integer, string

TASHKENT = timezone(timedelta(hours=5))
TABS = {"new": ("NEW", "PAID"), "work": ("PROCESSING",), "ready": ("READY",), "delivery": ("IN_DELIVERY",),
        "done": ("COMPLETED",), "closed": ("CANCELLED", "EXPIRED"), "all": ()}
STATUS = {"NEW": "Оформлен", "AWAITING_PAYMENT": "Ожидает оплаты", "PAID": "Оплачен", "PROCESSING": "В работе",
          "READY": "Собран", "IN_DELIVERY": "Передан курьеру", "COMPLETED": "Выполнен",
          "CANCELLED": "Отменён", "EXPIRED": "Не оплачен вовремя"}
PAY_STATUS = {"CREATED": "Ожидает оплаты", "PAID": "Оплачен", "FAILED": "Не оплачен", "REFUNDED": "Возвращён"}


def queue_dates(query, today):
    preset = query.get("date")
    if preset == "all":
        return "", ""
    if preset == "yesterday":
        yesterday = str(today - timedelta(days=1))
        return yesterday, yesterday
    days = {"today": 1, "week": 7, "month": 30}
    if preset in days:
        return str(today - timedelta(days=days[preset] - 1)), str(today)
    return query.get("from", ""), query.get("to", "")


def queue(shop, query):
    shop.require_operator()
    today = datetime.fromtimestamp(shop.now, TASHKENT).date()
    since, until = queue_dates(query, today)
    if since and until and since > until:
        raise Problem("validation", field="to")
    counts = dict.fromkeys(TABS, 0)
    rows = []
    term = query.get("q", "").strip().casefold()
    phone = re.sub(r"[\s()+-]", "", term)
    for record in shop.db.execute("SELECT data FROM orders WHERE archived=0 ORDER BY id DESC"):
        order = json.loads(record[0])
        day = str(datetime.fromtimestamp(order["created"], TASHKENT).date())
        if (since and day < since) or (until and day > until):
            continue
        if term and not (any(term in order[x].casefold() for x in ("number", "email", "name", "phone"))
                         or (phone.isdigit() and phone in order["phone"])):
            continue
        pay, method = order["payments"][-1], order["delivery"]["method"]
        fields = {"status": order["status"], "payment": pay["provider"], "delivery": method}
        if any(query.get(k) and v not in query[k].split(",") for k, v in fields.items()):
            continue
        tabs = ["all"] + [k for k, statuses in TABS.items() if order["status"] in statuses]
        for tab in tabs:
            counts[tab] += 1
        if query.get("tab", "new") in tabs:
            rows.append(shop.public(order, True))
    return dict(rows=rows, counts=counts, operators=OPERATORS, since=since, until=until, today=str(today))


def boutiques(shop):
    shop.require_operator()
    return [dict(row) for row in shop.db.execute("""
        SELECT id,city,city_uz,address,address_uz,eta,eta_uz FROM tariffs
        WHERE method='pickup' AND active=1 ORDER BY id""")]


def save_boutique(shop, data):
    shop.require_operator()
    if data.keys() - {"id", "city", "city_uz", "address", "address_uz", "eta", "eta_uz"}:
        raise Problem("validation")
    city = string(data, "city", 100, 1)
    address = string(data, "address", 200, 1)
    eta = string(data, "eta", 120)
    values = (city, string(data, "city_uz", 100) or city,
              address, string(data, "address_uz", 200) or address,
              eta, string(data, "eta_uz", 120) or eta)
    if data.get("id") is None:
        shop.db.execute("""INSERT INTO tariffs (city,city_uz,address,address_uz,eta,eta_uz,method,price,threshold,active)
                           VALUES (?,?,?,?,?,?,'pickup',0,NULL,1)""", values)
    elif not shop.db.execute("""UPDATE tariffs SET city=?,city_uz=?,address=?,address_uz=?,eta=?,eta_uz=?
                                WHERE id=? AND method='pickup' AND active=1""",
                             (*values, integer(data["id"], "id", 1))).rowcount:
        raise Problem("boutique_missing", 404)
    return boutiques(shop)


def remove_boutique(shop, data):
    shop.require_operator()
    # Retire the ID so a stale checkout cannot silently select a replacement boutique.
    if not shop.db.execute("UPDATE tariffs SET active=0 WHERE id=? AND method='pickup' AND active=1",
                           (integer(data.get("id"), "id", 1),)).rowcount:
        raise Problem("boutique_missing", 404)
    return boutiques(shop)


def spreadsheet(orders):
    rows = [["Номер", "Дата и время (Ташкент)", "Клиент", "Телефон", "E-mail", "Товары, сум", "Доставка, сум",
             "Итого, сум", "Способ оплаты", "Статус платежа", "Доставка", "Город / район", "Статус", "Ответственный"]]
    for o in orders:
        pay, delivery = o["payments"][-1], o["delivery"]
        rows.append([o["number"], datetime.fromtimestamp(o["created"], TASHKENT).strftime("%d.%m.%Y %H:%M"),
                     o["name"], o["phone"], o["email"], o["amount"], o["fee"], o["total"],
                     {COD: "При получении", "click": "Click", "payme": "Payme"}[pay["provider"]], PAY_STATUS[pay["status"]],
                     "Курьер" if delivery["method"] == "courier" else "Самовывоз", delivery["city"], STATUS[o["status"]],
                     OPERATORS.get(o["assigned"], "")])
    ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
    rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
    pkg = "http://schemas.openxmlformats.org/package/2006/relationships"
    sheet = []
    for n, row in enumerate(rows, 1):
        cells = []
        for i, value in enumerate(row):
            ref = chr(65+i) + str(n)
            if isinstance(value, int):
                cells.append(f'<c r="{ref}"><v>{value}</v></c>')
            else:
                value = escape(re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", str(value)))
                cells.append(f'<c r="{ref}" t="inlineStr"><is><t>{value}</t></is></c>')
        sheet.append(f'<row r="{n}">{"".join(cells)}</row>')
    result = BytesIO()
    with ZipFile(result, "w", ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                   '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                   '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
                   '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>')
        z.writestr("_rels/.rels", f'<Relationships xmlns="{pkg}"><Relationship Id="rId1" Type="{rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>')
        z.writestr("xl/workbook.xml", f'<workbook xmlns="{ns}" xmlns:r="{rel}"><sheets><sheet name="Заказы" sheetId="1" r:id="rId1"/></sheets></workbook>')
        z.writestr("xl/_rels/workbook.xml.rels", f'<Relationships xmlns="{pkg}"><Relationship Id="rId1" Type="{rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>')
        z.writestr("xl/worksheets/sheet1.xml", f'<worksheet xmlns="{ns}"><sheetData>{"".join(sheet)}</sheetData></worksheet>')
    return result.getvalue()

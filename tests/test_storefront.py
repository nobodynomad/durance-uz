from html.parser import HTMLParser
import json
from math import ceil
from pathlib import Path
import unittest
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET


ROOT = Path(__file__).resolve().parents[1]
STORE = ROOT / "durance"


class PageTags(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.tags = {}
        self.feed(page.read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attrs):
        self.tags.setdefault(tag, []).append(dict(attrs))


class StorefrontTests(unittest.TestCase):
    def test_both_locales_preserve_each_page_and_local_assets(self):
        sprite = ROOT / "assets/images/sprite.svg"
        symbols = {el.get("id") for el in ET.parse(sprite).findall(".//{*}symbol")}
        for folder, lang, alternate in [(STORE, "ru", STORE / "uz"), (STORE / "uz", "uz-Latn", STORE)]:
            for name in ["index.html", "candles.html", "jasmine.html", "cotton.html"]:
                with self.subTest(lang=lang, name=name):
                    tags = PageTags(folder / name).tags
                    self.assertEqual(tags["html"][0]["lang"], lang)
                    self.assertEqual(len(tags["h1"]), 1)
                    switches = [a for a in tags["a"] if "data-language-link" in a]
                    self.assertEqual(len(switches), 1)
                    self.assertEqual((folder / switches[0]["href"]).resolve(), alternate / name)
                    for tag, attr in [("a", "href"), ("img", "src"), ("link", "href"), ("script", "src")]:
                        for item in tags[tag]:
                            location = urlsplit(item.get(attr, ""))
                            if location.path and not (location.scheme or location.netloc):
                                self.assertTrue((folder / location.path).is_file(), location.path)
                    for use in tags["use"]:
                        location = urlsplit(use["href"])
                        self.assertEqual((folder / location.path).resolve(), sprite)
                        self.assertIn(location.fragment, symbols)
                    links = [a["href"] for a in tags["a"]]
                    self.assertIn("candles.html", links)
                    if name != "jasmine.html":
                        self.assertIn("jasmine.html", links)

    def test_campaign_content_and_shared_navigation_in_both_languages(self):
        sections = ["christmas", "festive", "christmas-story", "season", "scent-finder",
                    "refills", "collections", "daily", "advent", "linen-care", "gift-guide", "journal"]
        offers = ["calendar", "pine-spray", "cherry-spray", "rose-spray",
                  "camellia", "orange-spray", "jasmine", "neroli"]
        for folder in [STORE, STORE / "uz"]:
            with self.subTest(folder=folder):
                tags = PageTags(folder / "index.html").tags
                self.assertEqual([s["id"] for s in tags["section"] if "id" in s], sections)
                self.assertEqual([a["data-offer"] for a in tags["article"] if "data-offer" in a], offers)
                self.assertEqual([b["data-preview"] for b in tags["button"] if "data-preview" in b],
                                 [product for product in offers if product != "jasmine"])
                self.assertEqual([a["href"] for a in tags["a"] if "product-target" in a.get("class", "").split()], ["jasmine.html"])
                self.assertTrue(set(offers).issubset({b.get("data-save") for b in tags["button"]}))
                self.assertEqual([b["data-cart-add"] for b in tags["button"] if "data-cart-add" in b][:8], offers)
                primary_links = {a["href"] for a in tags["a"] if "btn--primary" in a.get("class", "").split()}
                self.assertTrue({"#season", "#offer-camellia", "#refills", "index.html#offer-calendar"}.issubset(primary_links))
                home = (folder / "index.html").read_text(encoding="utf-8")
                for section_id in ("linen-care", "journal"):
                    section = home.split(f' id="{section_id}" ', 1)[1].split("</section>", 1)[0]
                    self.assertIn('<button class="btn btn--primary" type="button">', section)
                self.assertEqual(len([a for a in tags["a"] if "scent-choice" in a.get("class", "").split()]), 5)
                tile_links = [a["href"] for a in tags["a"] if "tile-target" in a.get("class", "").split()]
                self.assertEqual(tile_links, ["candles.html", "#advent", "#refills", "candles.html", "#offer-neroli"])
                tile_buttons = [b.get("type") for b in tags["button"] if "tile-target" in b.get("class", "").split()]
                self.assertEqual(tile_buttons, ["button"] * 4)
                self.assertEqual(len(tags["time"]), 3)
                for page in folder.glob("*.html"):
                    markup = page.read_text(encoding="utf-8")
                    menu = markup.split('id="shop-menu"', 1)[1].split("</nav>", 1)[0]
                    before, candle_panel = menu.split('id="menu-candles"', 1)
                    candle_panel, after = candle_panel.split("</details>", 1)
                    self.assertEqual((before + after).count("<a "), 1)
                    for href in ["candles.html", "candles.html?type=classic", "candles.html?family=floral"]:
                        self.assertIn(f'href="{href}"', candle_panel)
                    self.assertIn('aria-controls="menu-candles"', before)
                    self.assertNotIn("#icon-chevron-", menu)
                    footer = markup.split("<footer", 1)[1].split("</footer>", 1)[0]
                    self.assertEqual(footer.count('<a '), 3)
                    self.assertEqual(footer.count('href="order/account.html"'), 2)
                    staff_prefix = "" if folder == STORE else "../"
                    self.assertIn(f'href="{staff_prefix}order/operator.html"', footer)
                    chrome = PageTags(page).tags
                    navigation = next(nav for nav in chrome["nav"] if nav.get("id") == "shop-menu")
                    self.assertIn("site-nav", navigation["class"].split())
                    toggle = next(b for b in chrome["button"] if b.get("aria-controls") == "shop-menu")
                    self.assertIn("site-nav__toggle", toggle["class"].split())
                    self.assertEqual(sum("site-nav__item" in li.get("class", "").split() for li in chrome["li"]), 10)
                    actions = [b for b in chrome["button"] if "link" in b.get("class", "").split()]
                    menu_links = [a for a in chrome["a"] if "site-nav__label" in a.get("class", "").split()]
                    self.assertEqual([a["href"] for a in menu_links], ["candles.html"])
                    label = "Свечи" if folder == STORE else "Shamlar"
                    self.assertRegex(menu, rf'<a [^>]*href="candles.html"[^>]*>{label}</a>')
                    menu_labels = [el for el in actions + chrome["summary"] + menu_links
                                   if "site-nav__label" in el.get("class", "").split()]
                    self.assertEqual(len(menu_labels), 10)
                    self.assertTrue(all("link--subtle" in b["class"].split() for b in menu_labels))
                    self.assertTrue(all(b.get("type") == "button" and "disabled" not in b and "formaction" not in b for b in actions))
                    cart = next(d for d in chrome["dialog"] if d.get("id") == "shop-cart")
                    self.assertIn("drawer--end", cart["class"].split())
                    self.assertNotIn("open", cart)
                    recommendations = next(s for s in chrome["section"] if s.get("aria-labelledby") == "cart-recommendations-title")
                    self.assertIn("hidden", recommendations)
                    self.assertCountEqual([b["data-recommendation-scroll"] for b in chrome["button"]
                                           if b.get("aria-controls") == "cart-recommendations-list"], ["previous", "next"])
                    cart_button = next(b for b in chrome["button"] if "data-cart-link" in b)
                    self.assertEqual(cart_button["data-drawer-target"], cart["id"])
                    self.assertEqual(cart_button["aria-haspopup"], "dialog")
                    additions = [b for b in chrome["button"] if "data-cart-add" in b]
                    tile_adds = [b["data-cart-add"] for b in additions if "btn--icon" in b["class"].split()]
                    steppers = [s for s in chrome["span"] if "data-cart-stepper" in s]
                    self.assertCountEqual([s["data-cart-stepper"] for s in steppers], tile_adds)
                    self.assertTrue(all("hidden" in s and s["role"] == "group" for s in steppers))
                    steps = [b["data-cart-step"] for b in chrome["button"] if "data-cart-step" in b]
                    self.assertEqual(steps, ["minus", "plus"] * len(steppers))
                    cart_actions = [b for b in chrome["button"] if "data-cart-go" in b]
                    self.assertEqual(len(cart_actions), len(additions) - len(tile_adds))
                    self.assertTrue(all(b["data-drawer-target"] == cart["id"] and "hidden" in b for b in cart_actions))
                    toast = next(div for div in chrome["div"] if "data-cart-toast" in div)
                    self.assertEqual(toast["role"], "status")
                    self.assertIn("hidden", toast)
                    self.assertTrue(any(b.get("data-dropdown-target") == "shop-languages" for b in chrome["button"]))

    def test_checkout_uses_the_same_dialog_in_the_storefront_and_on_its_route(self):
        for folder in (STORE, STORE / "uz"):
            with self.subTest(folder=folder):
                order_pages = folder / "order"
                checkout = PageTags(order_pages / "checkout.html").tags
                storefront = PageTags(folder / "candles.html").tags
                route_dialog = next(d for d in checkout["dialog"] if d.get("id") == "shop-checkout")
                store_dialog = next(d for d in storefront["dialog"] if d.get("id") == route_dialog["id"])
                self.assertIn("data-checkout-standalone", route_dialog)
                self.assertNotIn("data-checkout-standalone", store_dialog)
                self.assertEqual(checkout["h1"][0]["id"], route_dialog["aria-labelledby"])
                self.assertTrue(all("shop-header" not in h.get("class", "").split() for h in checkout["header"]))
                self.assertTrue(all(nav.get("id") != "shop-menu" for nav in checkout.get("nav", [])))
                close = next(b for b in checkout["button"] if "data-checkout-close" in b)
                self.assertEqual(close["type"], "button")
                self.assertIn("autofocus", close)
                self.assertFalse(any("checkout-back" in b.get("class", "") for b in checkout["button"]))
                help_links = [a for a in checkout["a"] if a.get("href", "").startswith("../order/terms.html#")]
                self.assertEqual([urlsplit(a["href"]).fragment for a in help_links], ["delivery", "returns", "rewards"])
                self.assertTrue(all(a.get("target") == "_blank" for a in help_links))
                contacts = [a["href"] for a in checkout["a"] if a.get("href", "").startswith(("tel:", "mailto:"))]
                self.assertEqual(contacts, ["tel:+998933992552", "mailto:info@durance.uz"])

    def test_payment_entry_and_result_use_the_same_fullscreen_dialog(self):
        for folder in (STORE, STORE / "uz"):
            for page in ("provider", "payment"):
                with self.subTest(folder=folder, page=page):
                    tags = PageTags(folder / "order" / f"{page}.html").tags
                    modal = next(d for d in tags["dialog"] if d.get("id") == "shop-payment")
                    self.assertIn("checkout-dialog", modal["class"].split())
                    title, = tags["h1"]
                    self.assertEqual(modal["aria-labelledby"], title["id"])
                    self.assertIn("autofocus", title)
                    close = next(b for b in tags["button"] if "data-checkout-close" in b)
                    self.assertNotIn("autofocus", close)
                    mount = next(d for d in tags["div"] if d.get("id") == "order-app")
                    self.assertEqual(mount["data-page"], page)
                    self.assertFalse(any("shop-header" in h.get("class", "").split() for h in tags.get("header", [])))
                    self.assertFalse(any("crumbs" in nav.get("class", "").split() for nav in tags.get("nav", [])))

    def test_legacy_cart_route_opens_the_drawer(self):
        for folder in (STORE, STORE / "uz"):
            with self.subTest(folder=folder):
                order_pages = folder / "order"
                cart = PageTags(order_pages / "cart.html").tags
                redirect = next(meta for meta in cart["meta"] if meta.get("http-equiv") == "refresh")
                self.assertEqual(redirect["content"], "0;url=../candles.html?cart=open")
                self.assertNotIn("form", cart)

    def test_site_navigation_is_available_in_the_component_guide(self):
        tags = PageTags(ROOT / "index.html").tags
        nav = next(nav for nav in tags["nav"] if nav.get("id") == "guide-site-nav")
        self.assertIn("site-nav", nav["class"].split())
        toggle = next(button for button in tags["button"] if button.get("aria-controls") == nav["id"])
        self.assertIn("site-nav__toggle", toggle["class"].split())
        self.assertTrue(any(a.get("href") == "#site-navigation-section" for a in tags["a"]))
        self.assertTrue(any("site-nav__subtoggle" in summary.get("class", "").split() for summary in tags["summary"]))

    def test_collection_cards_filters_and_cart_share_product_ids(self):
        for folder in (STORE, STORE / "uz"):
            page = folder / "candles.html"
            tags = PageTags(page).tags
            data = json.loads(page.read_text().split('<script id="store-data" type="application/json">')[1].split('</script>')[0])
            ids = [card["data-card"] for card in tags["article"] if "data-offer" not in card]
            self.assertEqual(ids, list(data["candles"]))
            self.assertEqual(set(ids), set(data["products"]))
            offer_template = page.read_text().split('<template id="saved-offers">')[1].split('</template>')[0]
            self.assertTrue(set(ids).isdisjoint(data["extraOffers"]))
            for offer_id, offer in data["extraOffers"].items():
                self.assertIn(f'data-card="{offer_id}"', offer_template)
                self.assertEqual(data["cartProducts"][offer_id][2], offer["price"])
                self.assertIn(offer["collection"], data["offerCollections"])
            for order in data["catalog"]["orders"].values():
                self.assertCountEqual(ids, order)
            self.assertTrue(set(ids).issubset(data["cartProducts"]))
            available = {key for key, item in data["candles"].items() if item.get("inStock", True)}
            self.assertTrue(available.issubset({b.get("data-cart-add") for b in tags["button"]}))
            self.assertTrue(set(ids).issubset({b.get("data-save") for b in tags["button"]}))
            collection_links = [a for a in tags["a"] if "data-collection" in a]
            self.assertEqual({a["data-collection"] for a in collection_links}, set(data["collections"]))
            for link in collection_links:
                selected = link["data-collection"] == "all"
                classes = link["class"].split()
                self.assertEqual(link.get("aria-current") == "true", selected)
                self.assertEqual("btn" in classes, selected)
                self.assertEqual("btn--primary" in classes, selected)
                self.assertEqual("link" in classes, not selected)
            self.assertFalse(any("data-load-more" in button for button in tags["button"]))
            page_size = next(int(el["data-page-size"]) for el in tags["div"] if "data-page-size" in el)
            page_count = ceil((len(ids) + len(data["extraOffers"])) / page_size)
            self.assertEqual([a["href"] for a in tags["a"] if "data-page" in a],
                             [f"candles.html?page={n}#catalog-results" for n in range(1, page_count + 1)])

    def test_local_prices_match_across_the_storefront(self):
        for folder, unit in [(STORE, "сум"), (STORE / "uz", "so‘m")]:
            with self.subTest(folder=folder):
                pages = {p.stem: p.read_text(encoding="utf-8").replace("\u00a0", " ") for p in folder.glob("*.html")}
                for page in pages.values():
                    self.assertNotRegex(page, r"£|€|\b(?:GBP|EUR)\b")
                    self.assertIn(f"361 389 {unit}", page)
                self.assertIn(f"659 928 {unit} <del>942 754 {unit}</del>", pages["index"])
                self.assertIn(f"252 972 {unit} <del>361 389 {unit}</del>", pages["candles"])
                self.assertIn(f"23 (3 614 {unit})", pages["jasmine"])
                data = json.loads(pages["candles"].split('<script id="store-data" type="application/json">')[1].split("</script>")[0])
                for product_id, candle in data["candles"].items():
                    self.assertEqual(data["cartProducts"][product_id][2], candle["price"])
                self.assertEqual(data["cartProducts"]["jasmine"][2], 361389)

    def test_jasmine_card_opens_the_same_locales_product_and_cart(self):
        for folder, name in [(STORE, "Жасмин"), (STORE / "uz", "Yasmin")]:
            with self.subTest(locale=folder.name):
                catalog = (folder / "candles.html").read_text(encoding="utf-8")
                card = catalog.split('data-card="jasmine">', 1)[1].split('</article>', 1)[0]
                self.assertIn(f'<a class="product-target" href="jasmine.html">{name}</a>', card)
                page = folder / "jasmine.html"
                tags = PageTags(page).tags
                data = json.loads(page.read_text().split('<script id="store-data" type="application/json">')[1].split('</script>')[0])
                products = [f["data-cart-product"] for f in tags["form"] if "data-cart-product" in f]
                self.assertEqual(products, ["jasmine"])
                self.assertIn(products[0], data["cartProducts"])
                self.assertEqual(data["candles"][products[0]]["sku"], "045240")
                quantity = next(i for i in tags["input"] if i.get("name") == "quantity")
                self.assertEqual([quantity[k] for k in ("type", "min", "step", "value")], ["number", "1", "1", "1"])
                thumbs = [b for b in tags["button"] if "data-gallery-src" in b and b.get("aria-controls") == "product-photo"]
                self.assertEqual([b["aria-pressed"] for b in thumbs].count("true"), 1)
                self.assertEqual(thumbs[0]["data-gallery-src"], next(i["src"] for i in tags["img"] if i.get("id") == "product-photo"))
                for thumb in thumbs:
                    self.assertTrue(thumb["data-gallery-alt"] and (folder / thumb["data-gallery-src"]).is_file())
                arrows = [b for b in tags["button"] if "data-gallery-step" in b and b.get("aria-controls") == "product-photo"]
                labels = ["Предыдущее фото", "Следующее фото"] if folder == STORE else ["Oldingi surat", "Keyingi surat"]
                self.assertEqual([b["aria-label"] for b in arrows], labels)
                self.assertEqual([(b["data-gallery-step"], b["aria-controls"]) for b in arrows],
                                 [("-1", "product-photo"), ("1", "product-photo")])
                self.assertIn("candles.html?family=floral", [a["href"] for a in tags["a"]])

    def test_cotton_catalog_link_and_compact_product(self):
        for folder, name in [(STORE, "Цветок хлопка"), (STORE / "uz", "G‘o‘za guli")]:
            with self.subTest(locale=folder.name):
                catalog = (folder / "candles.html").read_text(encoding="utf-8")
                card = catalog.split('data-card="cotton">', 1)[1].split('</article>', 1)[0]
                self.assertIn(f'<a class="product-target" href="cotton.html">{name}</a>', card)
                tags = PageTags(folder / "cotton.html").tags
                buttons = tags["button"]
                photos = [Path(b["data-gallery-src"]).stem for b in buttons
                          if "data-gallery-src" in b and b.get("aria-controls") == "product-photo"]
                self.assertEqual(photos, ["cotton", "cotton-scene", "workshop"])
                self.assertEqual([b["aria-expanded"] for b in buttons if "accordion__item-trigger" in b.get("class", "")],
                                 ["true", "false", "false"])
                self.assertTrue(any(b.get("data-cart-add") == "cotton" for b in buttons))
                self.assertTrue(any(b.get("data-save") == "cotton" for b in buttons))
                self.assertFalse(any("data-cart-product" in f for f in tags["form"]))

    def test_zoom_dialog_uses_the_same_product_gallery(self):
        for folder in (STORE, STORE / "uz"):
            for product in ("jasmine", "cotton"):
                with self.subTest(locale=folder.name, product=product):
                    tags = PageTags(folder / f"{product}.html").tags
                    trigger = next(b for b in tags["button"] if b.get("aria-controls") == "gallery-dialog")
                    self.assertTrue(trigger.get("aria-label") and trigger.get("aria-haspopup") == "dialog")
                    self.assertTrue(any(d.get("id") == "gallery-dialog" and d.get("aria-label") for d in tags["dialog"]))
                    images = [i["src"] for i in tags["img"] if i.get("id") in ("product-photo", "zoom-photo")]
                    self.assertEqual(len(images), 2)
                    self.assertEqual(images[0], images[1])
                    def thumbs_for(image):
                        return [(b["data-gallery-src"], b["data-gallery-alt"], b["aria-pressed"]) for b in tags["button"]
                                if "data-gallery-src" in b and b.get("aria-controls") == image]
                    self.assertEqual(thumbs_for("zoom-photo"), thumbs_for("product-photo"))
                    arrows = [b["data-gallery-step"] for b in tags["button"]
                              if b.get("aria-controls") == "zoom-photo" and b.get("aria-label") and "data-gallery-step" in b]
                    self.assertEqual(arrows, ["-1", "1"])


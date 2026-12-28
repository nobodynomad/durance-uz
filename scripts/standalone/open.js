(async () => {
  const virtualOrigin = "http://localhost";
  const home = "/durance/index.html";
  const display = document.getElementById("display");
  const loading = document.getElementById("loading");
  const data = id => document.getElementById(id).textContent.trim();
  const bytes = value => Uint8Array.from(atob(value), character => character.charCodeAt(0));
  const objectURL = (body, type) => URL.createObjectURL(new Blob([body], { type }));

  async function unpack(value) {
    const stream = new Blob([bytes(value)]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).json();
  }

  const site = await unpack(data("site"));
  const runtime = JSON.parse(data("runtime"));
  const prefix = "durance-offline:" + site.version + ":";
  const memory = new Map();
  let tabStorage;
  try {
    tabStorage = window.sessionStorage;
  } catch {
    // The preview still works when storage is disabled.
  }

  function storage(namespace) {
    return {
      getItem(key) {
        const name = prefix + namespace + key;
        try {
          return tabStorage?.getItem(name) ?? memory.get(name) ?? null;
        } catch {
          return memory.get(name) ?? null;
        }
      },
      setItem(key, value) {
        const name = prefix + namespace + key;
        const text = String(value);
        memory.set(name, text);
        try {
          tabStorage?.setItem(name, text);
        } catch {
          // Keep the value within this tab.
        }
      },
      removeItem(key) {
        const name = prefix + namespace + key;
        memory.delete(name);
        try {
          tabStorage?.removeItem(name);
        } catch {}
      },
    };
  }

  const database = storage("backend:");
  const localStorage = storage("local:");
  const sessionStorage = storage("session:");
  const pending = new Map();
  let serial = 0;
  let backendError;
  const workerURL = objectURL(site.worker, "text/javascript");
  let worker;
  function failBackend(error) {
    backendError = new Error(error);
    console.error(backendError);
    for (const promise of pending.values()) promise.reject(backendError);
  }

  try {
    worker = new Worker(workerURL);
    worker.addEventListener("error", event => failBackend(event.message || "Не удалось запустить демо."));
    worker.addEventListener("message", ({ data: message }) => {
      if (message.ready) {
        URL.revokeObjectURL(workerURL);
        return;
      }
      if (message.fatal) return failBackend(message.fatal);
      if (message.result?.snapshot) database.setItem("state", message.result.snapshot);
      const promise = pending.get(message.id);
      if (!promise) return;
      if ("error" in message) {
        console.error(message.error);
        promise.reject(new Error(message.error));
        return;
      }
      if (!message.result) {
        promise.reject(new Error("Пустой ответ демо."));
        return;
      }
      const { body, binary, status, headers } = message.result;
      promise.resolve(new promise.Response(binary ? bytes(body) : body, { status, headers }));
    });
    worker.postMessage({ init: { files: runtime, sources: site.sources, snapshot: database.getItem("state") } });
  } catch (error) {
    failBackend(error);
  }

  function fetchAPI(win, input, options = {}) {
    const url = new URL(input, virtualOrigin);
    if (url.origin !== virtualOrigin || !url.pathname.startsWith("/api/durance/")) {
      return Promise.reject(new Error("Адрес отсутствует в автономном демо."));
    }
    if (backendError) return Promise.reject(backendError);
    const id = ++serial;
    const signal = options.signal;
    if (signal?.aborted) return Promise.reject(signal.reason);
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        pending.delete(id);
        signal?.removeEventListener("abort", abort);
      };
      const abort = () => {
        cleanup();
        reject(signal.reason);
      };
      signal?.addEventListener("abort", abort, { once: true });
      pending.set(id, {
        Response: win.Response,
        resolve(response) { cleanup(); resolve(response); },
        reject(error) { cleanup(); reject(error); },
      });
      worker.postMessage({ id, path: url.pathname + url.search, method: options.method ?? "GET", body: options.body ?? "" });
    });
  }

  const urls = new Map();
  function assetURL(path) {
    if (urls.has(path)) return urls.get(path);
    const binary = site.assets[path];
    if (binary) {
      const url = objectURL(bytes(binary[1]), binary[0]);
      urls.set(path, url);
      return url;
    }
    const script = site.scripts[path];
    if (script) {
      const url = objectURL(script, "text/javascript");
      urls.set(path, url);
      return url;
    }
    const style = site.styles[path];
    if (style) {
      const css = style.replace(/url\((["']?)([^"')]+)\1\)/g, (original, quote, source) => {
        const resolved = new URL(source, virtualOrigin + path);
        const font = site.assets[resolved.pathname];
        return font ? 'url("data:' + font[0] + ';base64,' + font[1] + '")' : original;
      });
      const url = objectURL(css, "text/css");
      urls.set(path, url);
      return url;
    }
  }

  function rewriteURL(value, current) {
    if (value.startsWith("#")) return value;
    const url = new URL(value, current);
    if (url.origin !== virtualOrigin) return value;
    if (url.pathname === "/assets/images/sprite.svg" && url.hash) return url.hash;
    return assetURL(url.pathname) ?? url.href;
  }

  function rewriteMarkup(html, current) {
    return String(html).replace(/<[a-z][\w:-]*(?:[^'"<>]|"[^"]*"|'[^']*')*>/gi, tag =>
      tag.replace(/(\s)(href|src|srcset|action|poster|data-gallery-src)=(["'])(.*?)\3/gi, (original, space, key, quote, value) => {
        const replacement = key.toLowerCase() === "srcset"
          ? value.split(",").map(candidate => {
            const [source, width] = candidate.trim().split(/\s+/, 2);
            return rewriteURL(source, current) + (width ? " " + width : "");
          }).join(", ")
          : rewriteURL(value, current);
        return space + key + "=" + quote + replacement + quote;
      })
    );
  }

  function routeURL(input, base = virtualOrigin + home) {
    const url = new URL(input, base);
    if (url.origin !== virtualOrigin) return null;
    if (url.pathname.endsWith("/")) url.pathname += "index.html";
    if (url.pathname === "/durance") url.pathname += "/index.html";
    // HTML refresh redirects cannot resolve relative file paths in an embedded document.
    if (url.pathname.endsWith("/order/cart.html")) return routeURL("../candles.html?cart=open", url);
    if (/\/order\/detail\.html$/.test(url.pathname)) url.pathname = url.pathname.replace("detail.html", "account.html");
    return Object.hasOwn(site.pages, url.pathname) ? url : null;
  }

  const routeKey = url => url.pathname + url.search + url.hash;
  const address = url => "#" + encodeURIComponent(routeKey(url));
  const emptyHistoryState = () => (window.crypto?.randomUUID?.() || Math.random().toString(36).slice(2));
  function readAddress() {
    try {
      return routeURL(decodeURIComponent(window.location.hash.slice(1))) ?? routeURL(home);
    } catch {
      return routeURL(home);
    }
  }

  let screen;
  function writeHistory(url, doc, appState, replace) {
    const state = { durance: doc, appState, route: routeKey(url) };
    window.history[replace ? "replaceState" : "pushState"](state, "", address(url));
  }

  function render(url, doc) {
    const frame = document.createElement("iframe");
    frame.title = "Демо Durance";
    const view = { url, doc, frame };
    screen = view;
    const markup = rewriteMarkup(site.pages[url.pathname], url);
    const startup = "<script>window.__durance=parent.connectDurance(window)</scr" + "ipt>";
    frame.srcdoc = markup
      .replace(/<head>/i, "<head>" + startup)
      .replace(/<body\b[^>]*>/i, tag => tag + site.sprite);
    frame.addEventListener("load", () => {
      if (screen !== view) return;
      document.title = frame.contentDocument.title || "Durance";
      const anchor = frame.contentDocument.getElementById(view.url.hash.slice(1));
      anchor?.scrollIntoView();
    }, { once: true });
    display.replaceChildren(frame);
    loading.hidden = true;
  }

  function go(url, replace = false) {
    const doc = emptyHistoryState();
    writeHistory(url, doc, null, replace);
    render(url, doc);
  }

  function openInNewTab(url) {
    window.open(address(url), "_blank", "noopener");
  }

  window.connectDurance = win => {
    const view = screen;
    const doc = win.document;

    function edit(appState, input, replace = false) {
      const url = input == null ? view.url : routeURL(input, view.url);
      if (!url || view !== screen) return;
      writeHistory(url, view.doc, appState, replace);
      view.url = url;
    }

    function navigate(input, replace = false) {
      if (view !== screen) return;
      const url = routeURL(input, view.url);
      if (url) go(url, replace);
    }

    function hookProperty(prototype, prop, transform) {
      const property = Object.getOwnPropertyDescriptor(prototype, prop);
      Object.defineProperty(prototype, prop, {
        ...property,
        set(value) { property.set.call(this, transform(value)); },
      });
    }

    hookProperty(win.Element.prototype, "innerHTML", html => rewriteMarkup(html, view.url));
    hookProperty(win.HTMLImageElement.prototype, "src", value => rewriteURL(value, view.url));
    hookProperty(win.HTMLAnchorElement.prototype, "href", value => rewriteURL(value, view.url));

    win.addEventListener("click", event => {
      if (event.defaultPrevented || event.button !== 0) return;
      const link = event.target.closest?.("a[href]");
      if (!link || link.hasAttribute("download")) return;
      const url = routeURL(link.getAttribute("href"), view.url);
      if (!url) return;
      event.preventDefault();
      if (link.target === "_blank" || event.ctrlKey || event.metaKey || event.shiftKey) {
        openInNewTab(url);
        return;
      }
      const anchor = url.hash && doc.getElementById(url.hash.slice(1));
      if (anchor && url.pathname === view.url.pathname && url.search === view.url.search) {
        const oldURL = view.url.href;
        if (url.href !== oldURL) edit(null, url);
        anchor.scrollIntoView();
        if (url.href !== oldURL) win.dispatchEvent(new win.HashChangeEvent("hashchange", { oldURL, newURL: url.href }));
        return;
      }
      go(url);
    });

    win.addEventListener("submit", event => {
      const form = event.target;
      if (event.defaultPrevented || form.method !== "get" || !form.hasAttribute("action")) return;
      const url = routeURL(form.getAttribute("action"), view.url);
      if (!url) return;
      event.preventDefault();
      url.search = new URLSearchParams(new win.FormData(form, event.submitter));
      go(url);
    });

    return {
      location: {
        get href() { return view.url.href; },
        set href(input) { navigate(input); },
        get hash() { return view.url.hash; },
        get search() { return view.url.search; },
        get pathname() { return view.url.pathname; },
        get hostname() { return view.url.hostname; },
        get origin() { return view.url.origin; },
        assign(input) { navigate(input); },
        replace(input) { navigate(input, true); },
        reload() { if (view === screen) render(view.url, view.doc); },
      },
      history: {
        get state() { return window.history.state?.appState ?? null; },
        pushState(state, unused, url) { edit(state, url); },
        replaceState(state, unused, url) { edit(state, url, true); },
        back() { window.history.back(); },
      },
      localStorage,
      sessionStorage,
      fetch: (input, options) => fetchAPI(win, input, options),
    };
  };

  window.addEventListener("popstate", event => {
    const url = readAddress();
    const entry = event.state;
    const doc = entry?.route === routeKey(url) ? entry.durance : null;
    if (!doc || doc !== screen.doc) {
      if (doc) render(url, doc);
      else go(url, true);
      return;
    }
    const oldURL = screen.url.href;
    const oldHash = screen.url.hash;
    screen.url = url;
    const win = screen.frame.contentWindow;
    win.dispatchEvent(new win.PopStateEvent("popstate", { state: entry.appState }));
    if (oldHash !== url.hash) win.dispatchEvent(new win.HashChangeEvent("hashchange", { oldURL, newURL: url.href }));
  });

  const initial = readAddress();
  const existing = window.history.state;
  if (existing?.durance && existing.route === routeKey(initial)) render(initial, existing.durance);
  else go(initial, true);
})().catch(error => {
  console.error(error);
  document.getElementById("loading").textContent = "Не удалось открыть демо. Попробуйте открыть файл в актуальной версии браузера.";
});

(() => {
  'use strict';
  function takeData(id) {
    const node = document.getElementById(id);
    const value = JSON.parse(node.textContent);
    node.remove();
    return value;
  }

  const pages = takeData('preview-pages');
  const pictures = takeData('preview-pictures');
  const requested = new URLSearchParams(window.location.search).get('view');
  const view = Object.hasOwn(pages, requested) ? requested : 'ru-index';
  const page = pages[view];
  const catalog = '?view=' + page.locale + '-candles';

  // Some browsers restrict changing a local file's query through the History API.
  function currentRoute() {
    const url = new URL(window.location.href);
    const saved = window.history.state?.duranceQuery;
    if (typeof saved === 'string') url.search = saved;
    url.searchParams.set('view', view);
    return url;
  }
  function replaceState(state, title, nextURL) {
    try {
      window.history.replaceState(state, title, nextURL);
    } catch (error) {
      if (error.name !== 'SecurityError') throw error;
      window.history.replaceState({duranceQuery: nextURL.search}, title);
    }
  }

  function shopStorage() {
    try {
      const storage = window.localStorage;
      void storage.length;
      return storage;
    } catch {
      const prefix = 'DurancePreview:';
      let items = Object.create(null);
      if (window.name.startsWith(prefix)) {
        try { items = JSON.parse(window.name.slice(prefix.length)); } catch {}
      }
      function save() {
        if (!window.name || window.name.startsWith(prefix)) window.name = prefix + JSON.stringify(items);
      }
      return {
        getItem(key) { return items[key] ?? null; },
        setItem(key, value) { items[key] = String(value); save(); },
        removeItem(key) { delete items[key]; save(); }
      };
    }
  }

  function image(name) {
    if (!Object.hasOwn(pictures, name)) throw new Error('Missing embedded image: ' + name);
    const source = pictures[name];
    if (source.startsWith('blob:')) return source;
    const bytes = atob(source.slice(source.indexOf(',') + 1));
    const buffer = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) buffer[i] = bytes.charCodeAt(i);
    const type = source.slice(5, source.indexOf(';'));
    pictures[name] = URL.createObjectURL(new Blob([buffer], {type}));
    return pictures[name];
  }

  window.DuranceFile = { image, catalog, get route() { return currentRoute(); }, replaceState, storage: shopStorage() };
  document.documentElement.lang = page.lang;
  document.title = page.title;
  document.querySelector('meta[name=description]').content = page.description;
  for (const [locale, lang] of [['ru', 'ru'], ['uz', 'uz-Latn']]) {
    const link = document.createElement('link');
    link.rel = 'alternate';
    link.hreflang = lang;
    link.href = '?view=' + locale + '-' + page.name;
    document.head.append(link);
  }
  document.currentScript.insertAdjacentHTML('beforebegin', page.html.replace(/@@PHOTO:([\w.-]+)@@/g, (_, name) => image(name)));
})();

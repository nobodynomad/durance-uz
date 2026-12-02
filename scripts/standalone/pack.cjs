const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
const esbuild = require('esbuild');
const out = path.join(root, 'Durance-Uzbekistan.html');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const types = {'.webp':'image/webp', '.png':'image/png', '.otf':'font/otf', '.ttf':'font/ttf'};
function inlineFile(file) {
  const mime = types[path.extname(file)];
  assert(mime, file);
  return 'data:' + mime + ';base64,' + fs.readFileSync(path.join(root, file)).toString('base64');
}
function jsonText(value) { return JSON.stringify(value).replaceAll('<', '\\u003c'); }
function script(source) { return '<script>\n' + source.replace(/<\/script/gi, '<\\/script') + '\n</script>'; }

const routes = new Map();
for (const locale of ['ru', 'uz']) {
  for (const name of ['index', 'candles', 'cotton', 'jasmine']) {
    const file = (locale === 'ru' ? '' : 'uz/') + name + '.html';
    routes.set(file, {locale, name, view:locale + '-' + name});
  }
}
function pageLink(file, href) {
  if (href.startsWith('#')) return href;
  const url = new URL(href.replaceAll('&amp;', '&'), 'https://store.invalid/' + file);
  const target = routes.get(url.pathname.slice(1));
  assert(url.origin === 'https://store.invalid' && target, file + ' → ' + href);
  const query = new URLSearchParams([['view', target.view], ...url.searchParams]);
  return ('?' + query + url.hash).replaceAll('&', '&amp;');
}

const pages = {};
const photoNames = new Set();
for (const [file, {locale, name, view}] of routes) {
  const page = read('durance/' + file);
  let html = page.match(/<body class="storefront">([\s\S]*?)<\/body>/)[1];
  html = html.replace(/(<script id="store-data" type="application\/json">)([\s\S]*?)(<\/script>)/, (_, open, contents, close) => {
    const data = JSON.parse(contents);
    for (const id of Object.keys(data.cartProducts)) photoNames.add(id + '.webp');
    for (const id of Object.keys(data.sceneAlts)) photoNames.add(id + '-scene.webp');
    delete data.photo;
    return open + jsonText(data) + close;
  });
  html = html.replace(/(?:\.\.\/)+assets\/images\/sprite\.svg#/g, '#');
  html = html.replace(/(?:\.\.\/)+assets\/images\/durance\/([\w.-]+)/g, (_, key) => {
    photoNames.add(key);
    return '@@PHOTO:' + key + '@@';
  });
  html = html.replace(/(<a\b[^>]*?\shref=")([^"]+)(")/g, (_, start, href, end) => start + pageLink(file, href) + end);
  html = html.replace(/<form\b([^>]*?)\saction="([^"]*)"([^>]*)>/g, (_, before, action, after) => {
    assert.equal(action, 'candles.html');
    return '<form' + before + after + '><input type="hidden" name="view" value="' + locale + '-candles">';
  });
  assert(!html.includes('assets/images/'), file);
  pages[view] = {locale, name, lang:page.match(/<html lang="([^"]+)"/)[1], title:page.match(/<title>(.*?)<\/title>/s)[1],
    description:page.match(/<meta name="description" content="([^"]*)"/)[1], html};
}

const pictures = {};
for (const file of photoNames) pictures[file] = inlineFile('assets/images/durance/' + file);
const css = read('assets/styles/main.css').replace(/url\("\.\.\/fonts\/([^"]+)"\)/g,
  (_, file) => 'url("' + inlineFile('assets/fonts/' + file) + '")') + '\n' + read('theme.css') + '\n' + read('assets/styles/durance.css');
assert(!/url\((?!["']?data:)/i.test(css), 'CSS contains a non-embedded asset');
const symbolSheet = read('assets/images/sprite.svg').replace('<svg ', '<svg aria-hidden="true" focusable="false" width="0" height="0" style="position:absolute;overflow:hidden" ');
const notices = {};
for (const file of ['LICENSE','licenses/popper.txt','licenses/simple-icons.md','assets/images/LICENSE','assets/fonts/OFL.txt','assets/fonts/OFL-Jost.txt','assets/fonts/OFL-PlayfairDisplay.txt']) {
  notices[file] = read(file);
}

// Keep the real shop controls and data. Only substitute their file, URL and storage dependencies.
function replaceKnown(source, before, after, count=1) {
  assert.equal(source.split(before).length-1, count, before);
  return source.replaceAll(before, after);
}
async function pack() {
  const adapted = await esbuild.build({
    entryPoints:[path.join(root, 'src/scripts/durance.js')], bundle:true, write:false, minify:true, format:'iife', target:'es2020',
    define:{location:'window.DuranceFile.route', 'history.replaceState':'window.DuranceFile.replaceState', localStorage:'window.DuranceFile.storage'},
    plugins:[{name:'single-html', setup(build) {
      build.onLoad({filter:/\/(?:durance|storefront-cart|storefront-catalog)\.js$/}, async args => {
        let contents = fs.readFileSync(args.path,'utf8');
        switch(path.basename(args.path)) {
          case 'durance.js':
            contents = replaceKnown(contents, "data.photo + id + (data.sceneAlts[id] ? '-scene.webp' : '.webp')",
              "window.DuranceFile.image(id + (data.sceneAlts[id] ? '-scene.webp' : '.webp'))");
            contents = replaceKnown(contents, 'url.search = location.search;',
              "const targetView = url.searchParams.get('view');\n    url.search = location.search;\n    url.searchParams.set('view', targetView);");
            break;
          case 'storefront-cart.js':
            contents = replaceKnown(contents, "data.photo + id + '.webp'", "window.DuranceFile.image(id + '.webp')");
            break;
          case 'storefront-catalog.js':
            contents = replaceKnown(contents, "'candles.html?saved=1'", "(window.DuranceFile.catalog + '&saved=1')", 2);
            contents = replaceKnown(contents, "'candles.html'", 'window.DuranceFile.catalog');
            break;
        }
        return {contents, loader:'js', resolveDir:path.dirname(args.path)};
      });
    }}]
  });
  const result = [
    '<!doctype html><html lang="ru" data-theme="custom"><head>',
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="description" content="Durance в Узбекистане"><title>Durance в Узбекистане</title>',
    '<link rel="icon" type="image/png" href="' + inlineFile('assets/images/durance/favicon.png') + '">',
    '<style>' + css + '</style></head><body class="storefront">', symbolSheet,
    '<noscript><main class="wrapper shop-wrap"><h1>Durance в Узбекистане</h1><p>Чтобы посмотреть витрину, скачайте файл и откройте его в браузере с включённым JavaScript.</p></main></noscript>',
    '<script type="application/json" id="preview-pages">' + jsonText(pages) + '</script>',
    '<script type="application/json" id="preview-pictures">' + jsonText(pictures) + '</script>',
    '<script type="application/json" id="third-party-notices">' + jsonText(notices) + '</script>',
    script(fs.readFileSync(path.join(__dirname, 'open.js'),'utf8')), script(read('assets/scripts/main.js')),
    script(adapted.outputFiles[0].text), '</body></html>\n'
  ].join('\n');
  fs.writeFileSync(out, result);
  console.log(Object.keys(pages).length + ' views, ' + photoNames.size + ' images, ' + fs.statSync(out).size + ' bytes.');
}
pack().catch(error => { console.error(error); process.exitCode = 1; });

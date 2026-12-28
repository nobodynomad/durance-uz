// Build a self-contained demo from the same pages and API as the local preview.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { gzipSync } = require('node:zlib');
const esbuild = require('esbuild');

const root = path.resolve(__dirname, '../..');
const bytes = file => fs.readFileSync(path.join(root, file));
const read = file => bytes(file).toString('utf8');
const files = dir => fs.readdirSync(path.join(root, dir)).sort();
const json = data => JSON.stringify(data).replaceAll('<', '\\u003c');
const hash = data => createHash('sha256').update(data).digest('hex');
const pack = data => [gzipSync(data, { level: 9 }).toString('base64'), true];
const pyodide = 'node_modules/pyodide/';

function collectPages() {
  const pages = {};
  for (const dir of ['durance', 'durance/order', 'durance/uz', 'durance/uz/order']) {
    for (const name of files(dir).filter(name => name.endsWith('.html'))) {
      const route = '/' + dir + '/' + name;
      // Each document runs in srcdoc. Resolve relative data paths against its virtual URL.
      pages[route] = read(route).replace(
        /(<script id="store-data" type="application\/json">)(.+?)(<\/script>)/s,
        (_, start, raw, end) => {
          const data = JSON.parse(raw);
          for (const key of ['shop', 'photo']) {
            data[key] = new URL(data[key] || './', 'http://localhost' + route).href;
          }
          return start + json(data) + end;
        }
      );
    }
  }
  return pages;
}

function collectAssets(css) {
  const types = {
    '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml',
    '.otf': 'font/otf', '.ttf': 'font/ttf',
  };
  const assets = {};
  const fonts = new Set(Array.from(css.matchAll(/fonts\/([\w.-]+\.(?:otf|ttf))/g), match => match[1]));
  function add(file) {
    const type = types[path.extname(file)];
    if (type) assets[file] = [type, bytes(file).toString('base64')];
  }
  for (const font of [...fonts].sort()) add('/assets/fonts/' + font);
  for (const image of files('assets/images/durance')) add('/assets/images/durance/' + image);
  return assets;
}

function client(name) {
  // Only the storefront needs the virtual router, tab storage and embedded HTTP handler.
  const globals = ['location', 'history', 'localStorage', 'sessionStorage', 'fetch'];
  return esbuild.buildSync({
    absWorkingDir: root,
    entryPoints: ['src/scripts/' + name + '.js'],
    outdir: 'assets/scripts',
    bundle: true, write: false, minify: true, format: 'iife', target: 'es2020',
    sourcemap: 'inline',
    define: name === 'durance' ? Object.fromEntries(globals.map(k => [k, '__durance.' + k])) : {},
  }).outputFiles[0].text;
}

function collectSite() {
  const styles = Object.fromEntries(
    ['/theme.css', '/assets/styles/main.css', '/assets/styles/durance.css'].map(file => [file, read(file)])
  );
  const sources = {};
  for (const name of files('scripts/durance').filter(name => name.endsWith('.py'))) {
    sources['durance/' + name] = read('scripts/durance/' + name);
  }
  sources['inventory.json'] = read('durance/inventory.json');
  sources['backend.py'] = read('scripts/standalone/backend.py');
  const site = {
    pages: collectPages(),
    styles,
    assets: collectAssets(styles['/assets/styles/main.css']),
    scripts: {
      '/assets/scripts/main.js': client('main'),
      '/assets/scripts/durance.js': client('durance'),
      '/studio.js': read('studio.js'),
    },
    sprite: read('assets/images/sprite.svg').replace(
      '<svg ', '<svg aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;pointer-events:none" '
    ),
    worker: [pyodide + 'pyodide.asm.js', pyodide + 'pyodide.js', 'scripts/standalone/worker.js'].map(read).join('\n'),
    sources,
  };
  site.version = hash(JSON.stringify(site)).slice(0, 12);
  return site;
}

async function collectRuntime() {
  // SQLite is distributed separately. Pin it to the exact wheel in Pyodide's lockfile.
  const { info, packages: { sqlite3 } } = JSON.parse(read(pyodide + 'pyodide-lock.json'));
  const url = 'https://cdn.jsdelivr.net/pyodide/v' + info.version + '/full/' + sqlite3.file_name;
  const response = await fetch(url);
  assert(response.ok, 'SQLite download failed: HTTP ' + response.status);
  const wheel = Buffer.from(await response.arrayBuffer());
  assert.equal(hash(wheel), sqlite3.sha256, 'SQLite checksum mismatch');
  const lock = JSON.stringify({ info, packages: { sqlite3 } });
  return {
    'pyodide.asm.wasm': pack(bytes(pyodide + 'pyodide.asm.wasm')),
    'python_stdlib.zip': pack(bytes(pyodide + 'python_stdlib.zip')),
    [sqlite3.file_name]: pack(wheel),
    'pyodide-lock.json': [Buffer.from(lock).toString('base64'), false],
  };
}

async function build() {
  const site = collectSite();
  const runtime = await collectRuntime();
  const notices = {
    'OFL.txt': read('assets/fonts/OFL.txt'),
    'OFL-Jost.txt': read('assets/fonts/OFL-Jost.txt'),
    'OFL-PlayfairDisplay.txt': read('assets/fonts/OFL-PlayfairDisplay.txt'),
    'Morph UI Kit': read('LICENSE'),
    'Icon sprite': read('assets/images/LICENSE'),
    'Simple Icons': read('licenses/simple-icons.md'),
    Pyodide: read('licenses/pyodide.txt'),
    Popper: read('licenses/popper.txt'),
  };
  const embed = (id, data) => '<script id="' + id + '" type="application/json">' + data + '</script>';
  const bundle = [
    embed('site', pack(JSON.stringify(site))[0]),
    embed('runtime', json(runtime)),
    embed('notices', json(notices)),
    '<script>\n' + read('scripts/standalone/open.js').replace(/<\/script/gi, '<\\/script') + '</script>',
  ].join('\n');
  const html = read('scripts/standalone/template.html').replace('<!-- bundle -->', () => bundle);
  fs.writeFileSync(path.join(root, 'Durance-Uzbekistan.html'), html);
  console.log('Durance-Uzbekistan.html:', Object.keys(site.pages).length, 'pages,', Object.keys(site.assets).length, 'assets');
}

build().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

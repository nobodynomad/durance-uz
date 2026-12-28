import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import postcss from 'postcss';
import * as sass from 'sass';
import SVGSpriter from 'svg-sprite';
import { addPaletteBindings, paletteFunctions } from './build-palette.mjs';
import { buildStorefront } from '../src/storefront/pages.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = path.join(root, 'src');
const assets = path.join(root, 'assets');

async function buildIcons() {
  const folder = path.join(source, 'images/icons');
  const spriter = new SVGSpriter({
    mode: { symbol: { dest: '.', sprite: 'sprite.svg' } },
    shape: {
      id: { generator: 'icon-%s' },
      transform: [{ svgo: { plugins: [
        { name: 'removeAttrs', params: { attrs: '(fill|stroke|style)' } },
        { name: 'removeTitle' }, { name: 'removeDesc' }, { name: 'removeDimensions' }
      ] } }]
    },
    svg: { xmlDeclaration: false, doctypeDeclaration: false, dimensionAttributes: false }
  });
  for (const name of (await readdir(folder)).sort()) {
    if (name.endsWith('.svg')) {
      const file = path.join(folder, name);
      spriter.add(file, name, await readFile(file, 'utf8'));
    }
  }
  const { result } = await spriter.compileAsync();
  await writeFile(path.join(assets, 'images/sprite.svg'), result.symbol.sprite.contents);
  await cp(path.join(folder, 'LICENSE'), path.join(assets, 'images/LICENSE'));
}

async function writeManifest(name, data) {
  const file = path.join(root, name + '.html');
  const page = await readFile(file, 'utf8');
  const slot = new RegExp(`(<script id="${name}-data" type="application/json">)[\\s\\S]*?(</script>)`);
  if (!slot.test(page)) throw new Error('Manifest slot is missing in ' + name + '.html');
  await writeFile(file, page.replace(slot, (_, start, end) => start + JSON.stringify(data) + end));
}

await Promise.all(['styles', 'scripts', 'fonts', 'images'].map(dir =>
  mkdir(path.join(assets, dir), { recursive: true })));
const palette = {scales: {}, roles: {}};
const { css } = sass.compileString(`
  @use "main";
  @use "abstracts/tokens/theme-default" as theme;
  @use "abstracts/tokens/palette-assignments" as choices;
  $_: morph-palette(theme.$theme-default-base-colors, theme.$role-shades, choices.$assignments, theme.$theme-default-shadows);
`, {
  loadPaths: [path.join(source, 'styles')], style: 'compressed', functions: paletteFunctions(palette)
});
const typography = {};
postcss.parse(css).walkDecls(/^--type-(?:size-\d+|[a-z-]+-(?:(?:size|leading)-(?:desktop|tablet|mobile)|weight|tracking))$/, ({ prop, value }) => {
  typography[prop] = value.trim();
});
await Promise.all([
  writeFile(path.join(assets, 'styles/main.css'), addPaletteBindings(css, palette) + '\n'),
  writeFile(path.join(assets, 'styles/durance.css'), sass.compile(path.join(source, 'styles/durance.scss'), { style: 'compressed' }).css + '\n'),
  writeManifest('palette', palette),
  writeManifest('typography', typography),
  build({
    entryPoints: ['main', 'durance'].map(name => path.join(source, 'scripts', name + '.js')),
    outdir: path.join(assets, 'scripts'),
    bundle: true, minify: true, target: 'es2020', format: 'iife'
  }),
  buildStorefront(root),
  cp(path.join(source, 'fonts'), path.join(assets, 'fonts'), { recursive: true }),
  buildIcons()
]);

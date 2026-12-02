import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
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
const palettePage = path.join(root, 'palette.html');
const page = await readFile(palettePage, 'utf8');
const dataBlock = /(<script id="palette-data" type="application\/json">)[\s\S]*?(<\/script>)/;
if (!dataBlock.test(page)) throw new Error('Palette manifest slot is missing');
await Promise.all([
  writeFile(path.join(assets, 'styles/main.css'), addPaletteBindings(css, palette) + '\n'),
  writeFile(path.join(assets, 'styles/durance.css'), sass.compile(path.join(source, 'styles/durance.scss'), { style: 'compressed' }).css + '\n'),
  writeFile(palettePage, page.replace(dataBlock, (_, start, end) => start + JSON.stringify(palette) + end)),
  build({
    entryPoints: ['main', 'durance'].map(name => path.join(source, 'scripts', name + '.js')),
    outdir: path.join(assets, 'scripts'),
    bundle: true, minify: true, target: 'es2020', format: 'iife'
  }),
  buildStorefront(root),
  cp(path.join(source, 'fonts'), path.join(assets, 'fonts'), { recursive: true }),
  buildIcons()
]);

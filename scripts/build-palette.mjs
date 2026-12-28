import * as sass from 'sass';
import postcss from 'postcss';

// Read the same Sass maps that produce the component stylesheet. Only numeric
// shade indices are editable; neutral.white and neutral.black are aliases.
export function paletteFunctions(palette) {
  function shadeId(pair) {
    const [family, step] = pair.asList.toArray();
    return family.text + '-' + step.value;
  }
  function collectRoles(map, prefix) {
    for (const [key, value] of map.contents) {
      const name = prefix + '-' + (key instanceof sass.SassNumber ? key.value : key.text);
      if (value instanceof sass.SassMap) collectRoles(value, name);
      else palette.roles[name] = value instanceof sass.SassList ? shadeId(value) : null;
    }
  }
  return {
    'morph-palette($scales, $bindings, $assignments, $shadows)'([scales, bindings, assignments, shadows]) {
      for (const [family, steps] of scales.contents) {
        const colors = {};
        for (const [step, color] of steps.contents) {
          if (!(step instanceof sass.SassNumber)) continue;
          colors[step.value] = '#' + color.toSpace('rgb').channels.toArray()
            .map(n => Math.round(n).toString(16).padStart(2, '0')).join('').toUpperCase();
        }
        palette.scales[family.text] = colors;
      }
      collectRoles(bindings, '--clr');
      for (const [size] of shadows.contents) palette.roles['--shadow-' + size.text] = 'neutral-13';
      for (const [name, pair] of assignments.assertMap().contents) palette.roles[name.text] = shadeId(pair);
      return sass.sassNull;
    }
  };
}

export function addPaletteBindings(css, palette) {
  const sheet = postcss.parse(css);
  sheet.walkDecls(/^--clr-/, decl => {
    const role = decl.prop;
    if (!Object.hasOwn(palette.roles, role)) throw new Error('Unknown palette role ' + role);
    const shade = palette.roles[role];
    const chosen = '--morph-role-' + role.slice(2);
    if (role === '--clr-background-backdrop') {
      const ink = shade ? 'var(--morph-swatch-' + shade + ')' : 'var(--clr-background-inverted)';
      decl.value = 'color-mix(in srgb,var(' + chosen + ',' + ink + ') 40%,transparent)';
      return;
    }
    // An explicit role assignment wins, then a hand-edited shade. Otherwise
    // retain the original role, including the kit's three quick-theme aliases.
    let fallback = shade ? 'var(--morph-edit-' + shade + ',' + decl.value + ')' : decl.value;
    // Keep saved theme.css assignments available after renaming a role.
    if (role.startsWith('--clr-background-accent_surface-')) {
      fallback = 'var(' + chosen.replace('accent_surface', 'brand') + ',' + fallback + ')';
    } else if (role === '--clr-foreground-inverted-1') {
      fallback = 'var(--morph-role-clr-foreground-inverted,' + fallback + ')';
    }
    decl.value = 'var(' + chosen + ',' + fallback + ')';
  });
  const swatches = postcss.rule({selector: ':root'});
  for (const [family, colors] of Object.entries(palette.scales)) {
    for (const [step, hex] of Object.entries(colors)) {
      const id = family + '-' + step;
      const base = id === 'accent-5' ? 'var(--morph-accent,' + hex + ')' : hex;
      swatches.append({prop: '--morph-swatch-' + id, value: 'var(--morph-edit-' + id + ',' + base + ')'});
    }
  }
  sheet.append(swatches);
  return sheet.toString();
}

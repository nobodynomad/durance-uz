# Morph icons — Microsoft Fluent and Simple Icons

The project uses 102 local SVGs from [Fluenticons](https://github.com/coltongriffith/fluenticons), the viewer for Microsoft's Fluent UI System Icons. Four social-platform logos are from [Simple Icons](https://github.com/simple-icons/simple-icons). All drawings use a 24 × 24 canvas.

- Catalog commit: `6d610e8f06e418039450c0a86978cef99cb09b69`.
- Microsoft source commit: `9cf8af0f95a555918a60b8147a2f33a6a1248442`.
- Matching `@fluentui/svg-icons` version: `1.1.341`.
- License: [Microsoft MIT license](LICENSE).
- Source filenames: `public/icons/ic_fluent_{name}_24_{style}.svg`. Local names replace underscores with hyphens and omit the prefix and size, e.g. `engine-regular.svg`. Drawings are copied unchanged.

Use Regular for navigation and actions and Filled for feedback states. The SVG symbols inherit the foreground color through the `.icon` class.

The unmodified `facebook.svg`, `instagram.svg`, `tiktok.svg` and `youtube.svg` marks come from Simple Icons commit `cd796c98565fc466923fc1128b962e133fa3c612`. See the [Simple Icons license](../../../licenses/simple-icons.md).

Run `npm run build` in the repository root to generate `assets/images/sprite.svg`. Size icons using `icon--sm` (16px), `icon--md` (20px), or `icon--lg` (24px).

For a new icon, add the source SVG here, rebuild the sprite and add its example to the gallery in `index.html`. The symbol ID is `icon-` followed by the source filename without its extension.

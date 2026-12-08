# Readest Template Sync

Sync local [Readest](https://readest.com) book and PDF annotations into your Obsidian vault using **your own Readest Nunjucks custom export template**, with safe, non-destructive re-syncs.

## Why this plugin?

Readest lets you define a custom Nunjucks/Jinja-style Markdown template under **Export Annotations → Markdown → Advanced → Use Custom Template**, stored locally in Readest's `settings.json`. However, manual export has to be repeated whenever you add highlights, while Readest's built-in Obsidian push uses a fixed format instead of your custom template.

**Readest Template Sync** bridges that gap:
- **Uses your Readest template directly:** automatically reads `globalViewSettings.noteExportConfig.customTemplate` from Readest's local `settings.json` (or lets you set an override template inside Obsidian).
- **Exact Readest Nunjucks compatibility:** supports Readest's filters (`date`, `default`, `truncate`, `trim`, `replace`, `upper`, `lower`, `capitalize`, `title`, `length`, `first`, `last`, `join`, `nl2br`, `blockquote`), multi-line callout quoting (`quoteRest`), and official Readest deep links (`readest://book/{hash}/annotation/{id}?cfi=...` and `https://web.readest.com/o/book/{hash}/annotation/{id}?cfi=...`).
- **Safe, non-destructive re-sync:** tracks books by `readest_book_id` in YAML frontmatter (so you can rename or move notes without duplicates) and updates only the section between `<!-- readest-template-start -->` and `<!-- readest-template-end -->`, preserving manual frontmatter edits and personal notes outside the markers.
- **Local cover sync:** optionally copies each book's `cover.png` into your vault (e.g. `Attachments/ReadestCovers/<hash>.png`) so `coverImageUrl` renders in note bodies and Obsidian Properties / Bases.
- **Smart filtering:** skips unannotated books, freehand `ink` drawings, deleted annotations, and honors Readest's `excludedColors` and `excludedStyles`.

## Commands

- **Sync all Readest books** (also available via the left ribbon book icon)
- **Sync single Readest book...** (fuzzy picker for individual books/PDFs)

Optional **Auto-sync on startup** and **periodic auto-sync interval** are off by default and can be enabled in plugin settings.

## Installation

### Via BRAT
1. Install the [BRAT](https://github.com/TfTHacker/obsidian42-brat) plugin in Obsidian.
2. Open BRAT settings → **Add Beta plugin** → paste `https://github.com/guilherme-silva-accioli/obsidian-readest-template-sync`.
3. Enable **Readest Template Sync** in **Settings → Community plugins**.

### Manual installation
1. Download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub Release.
2. Place them in `<YourVault>/.obsidian/plugins/readest-template-sync/`.
3. Reload and enable **Readest Template Sync** in **Settings → Community plugins**.

## Local data & privacy disclosure

- **Desktop only (`isDesktopOnly: true`):** uses Node's `fs` module in read-only mode to read Readest's local data directory (`%APPDATA%\com.bilingify.readest` on Windows, `~/Library/Application Support/com.bilingify.readest` on macOS, or `$XDG_DATA_HOME/com.bilingify.readest` on Linux). It never modifies Readest's files.
- **Zero network requests:** all syncing happens 100% locally offline.

## Development

```bash
npm install
npm run build
npm test
```

## License

MIT

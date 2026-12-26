# Room Floorplan

A clean, offline-first 2D floorplan and furniture placement tool for desktop, tablet, and mobile browsers. Draw walls on a metric or imperial drafting grid, drag proportional furniture with free custom dimensions, snap hinged doors and windows onto walls, annotate walkway clearances, and export crisp watermark-free PNG plans.

> Status: `v001 · Beta` — local build verified, pending single-line GitHub repository creation and Pages deployment.

## Features

- **Preloaded starter layouts**: Opens immediately with a furnished 1BR studio apartment example, plus one-tap Bedroom and Blank Room presets.
- **Drafting tools**: Draw walls with orthogonal and endpoint snapping, snap doors (4-way swing flip) and glazed windows directly onto walls, and add architectural dimension lines (highlights walkways under 60 cm).
- **Proportional furniture & free custom sizes**: 27 top-down architectural items across Living, Bedroom, Dining/Kitchen, and Bath/Custom. Resize freely via corner handles or type exact width, depth, rotation, finish swatch, and label—no paywall.
- **Watermark-free PNG export**: One-click high-resolution PNG sheet with project title, floor area (`m²` / `坪` in Traditional Chinese / `sq ft`), and graphic scale bar.
- **Undo/Redo & local backup**: 50-step Undo/Redo, continuous local auto-save, and one-click JSON backup/restore.

## Privacy & Page Views

All floorplans and settings stay strictly on your device—no account, no uploads, no ads. Once deployed to GitHub Pages, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/room-floorplan/` without URL parameters, user input, or floorplan data. Local previews, offline launches, and downloaded HTML files skip counting.

## Updates and Offline Use

Browser tabs check for a new release when opened or reloaded. Installed home-screen apps keep an isolated copy and only update via **? → Check for updates and install**.

With the page focused, press `Ctrl+S`, `⌘S`, or **? → Download offline HTML** to save a standalone fixed-version HTML file. Download again when a newer release is available.

For iPhone and iPad, use Safari's **Share → Add to Home Screen**. For Android, open Chrome's **⋮ → Install / Add to Home screen**.

## Keyboard Shortcuts

- `R`: Rotate selected furniture 90°
- `Delete` / `Backspace`: Delete selected item
- `Arrow keys` (`Shift` + Arrow): Nudge 5 cm (20 cm)
- `Ctrl/⌘ + Z` / `Ctrl/⌘ + Shift + Z`: Undo / Redo
- `Space` + drag: Pan canvas
- `Escape`: Cancel tool / close drawer / deselect
- `Ctrl/⌘ + S`: Download offline HTML

## Development

Requires Node.js 22.15+ (or 24+) and Git. Run from the project root:

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Preview at `http://127.0.0.1:4173/`. All 18 localized directory names live in `tools/directory-names.json`.

## Author and License

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)

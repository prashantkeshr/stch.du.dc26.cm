# Dhurta Sketch

A local-first creative canvas: drawing, shapes, text, images and layouts in one document. No account, no
server. Design notes are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Run it

Needs Node 22 or newer.

```powershell
npm install
```
```powershell
npm run dev
```

Open http://localhost:5440.

| Command | What it does |
|---|---|
| `npm test` | Unit and storage tests (Vitest) |
| `npm run e2e` | Builds, then runs browser tests against the build using the installed Microsoft Edge |
| `npm run build` | Type-check and static build into `dist/` |

## Deploy

Live at https://sketch.dhurta.com.

`dist/` is a static site with relative paths and hash routing, so it works at a domain root or a sub-path.
`.github/workflows/deploy.yml` publishes `main` to GitHub Pages (set Pages source to "GitHub Actions").
For Cloudflare Pages use build command `npm run build` and output folder `dist`.

## Projects and files

Projects are stored in this browser (IndexedDB). Clearing site data removes them, so download copies of
work you care about: **Main menu → Download project** gives `.dsketch.zip` or `.dsketch.json`, and
**Open file** on the dashboard brings them back. 20 versions per project are kept.

## Media

The Senses panel reads static JSON from senses.dhurta.org and downloads chosen images from the Pixabay
CDN into local storage. It contacts those sites only when you open it. Nothing is uploaded. Images are under
the Pixabay Content License; the creator's name is kept with each image.

## Feature status

**Completed**
- Dashboard: sheet presets, 11 templates, search, sort, categories, rename, duplicate, delete, import, storage use
- Infinite canvas: pan, zoom, pinch, grid, rulers, minimap, multiple pages, frames (artboards)
- Select, marquee, lasso, move, resize, rotate, group, lock, hide, layer order, align, distribute
- Snapping and smart guides, context menu, keyboard shortcuts, clipboard, undo/redo (200 steps)
- Rectangle (with radius), ellipse, polygon, star, line, arrow; fill, stroke, dashes, opacity, shadow
- Text boxes: 9 fonts, weight, size, italic, underline, alignment, line height, tracking, bulleted and numbered lists
- Pencil with stabiliser; pen, pressure brush, calligraphy and marker; highlighter; whole-object eraser
- Shape correction for lines, one-stroke arrows, circles, ellipses, rectangles, rounded rectangles,
  triangles and diamonds: suggest, automatic or off; Undo returns the hand-drawn stroke
- Sticky notes, and text inside any shape
- Connectors that stay attached: straight, right-angle (routed around shapes) or curved; arrowheads and labels
- Flowchart, UML, entity-relationship, network and organisation shape libraries
- Mind maps (Tab adds a child, Enter a sibling) with balanced layout; layered auto layout in two directions
- Pen tool with Bézier handles, node editing, convert shapes and strokes to paths
- Linear and radial gradients; union, subtract, intersect and exclude that keep curves
- Components with linked copies on the same page, colour and wording overrides, detach
- Images: import PNG, JPEG, WebP, GIF, SVG; flip, resize, rotate, radius; Senses library
- Autosave, two-tab conflict protection, version history, project JSON/ZIP
- Export PNG, JPEG, WebP, SVG, PDF (page, selection, frame, all pages, all frames)
- Light, dark and system themes; installable, works offline after the first visit

**Planned** (in roadmap order)
- R2 remainder: more brush types, partial eraser, recognising other polygons
- R3 remainder: draw.io XML import and export, hand-placed connector bends, tree and radial layouts
- R4 remainder: blur, masks, text on path, components shared across pages
- R5: crop, adjustments, filters, blend modes, background removal, retouching
- R6: auto layout, design tokens, prototype links and player, HTML/CSS export
- R7: presentation mode, print options
- R8: text-to-diagram, layout and colour suggestions, optional AI providers
- R9: PDF import, plugins, spatial index and Web Workers for very large documents

**Unsupported for now**: real-time collaboration, cloud sync, accounts, editable vectors from raster media.

## Known limitations
- PDF pages are images, so their text is not selectable.
- SVG export names fonts but does not embed them.
- Imported SVG is placed as an image, not as editable paths.
- Rich text styles apply to a whole text box, not to individual words.
- Right-angle routing considers up to 40 nearby shapes and does not keep connectors apart from each other.
- Boolean operations and node editing do not apply to diagram-library shapes, images or text.
- A linked copy cannot be resized or rotated, and parts added, moved or deleted inside it revert to the main component.
- Pressure brushes simulate pressure from speed when no stylus is used.
- Resizing a multi-selection that contains rotated objects is approximate when stretched unevenly.
- Pasting between projects does not carry images.
- Shortcuts cannot be customised yet.
- Tested in Edge/Chromium. Firefox, Safari, real touch devices and stylus are not yet verified.
- The canvas itself is not readable by screen readers; the layers panel is the text view of the document.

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
- Dashboard: sheet presets, 4 templates, search, sort, categories, rename, duplicate, delete, import, storage use
- Infinite canvas: pan, zoom, pinch, grid, rulers, minimap, multiple pages, frames (artboards)
- Select, marquee, lasso, move, resize, rotate, group, lock, hide, layer order, align, distribute
- Snapping and smart guides, context menu, keyboard shortcuts, clipboard, undo/redo (200 steps)
- Rectangle (with radius), ellipse, polygon, star, line, arrow; fill, stroke, dashes, opacity, shadow
- Text boxes: 9 fonts, weight, size, italic, underline, alignment, line height, tracking, bulleted and numbered lists
- Pencil with stabiliser, highlighter, whole-object eraser (early Release 2)
- Images: import PNG, JPEG, WebP, GIF, SVG; flip, resize, rotate, radius; Senses library
- Autosave, two-tab conflict protection, version history, project JSON/ZIP
- Export PNG, JPEG, WebP, SVG, PDF (page, selection, frame, all pages, all frames)
- Light, dark and system themes; installable, works offline after the first visit

**Planned** (in roadmap order)
- R2: more brushes, pressure-varying width, partial eraser, shape recognition, sticky notes, attached connectors
- R3: flowchart, UML, ER and network libraries, mind maps, routing, auto layout, draw.io XML
- R4: pen and Bézier tool, node editing, gradients, blur, boolean operations, masks, text on path, components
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
- Stroke pressure is recorded but not yet drawn as varying width.
- Resizing a multi-selection that contains rotated objects is approximate when stretched unevenly.
- Pasting between projects does not carry images.
- Shortcuts cannot be customised yet.
- Tested in Edge/Chromium. Firefox, Safari, real touch devices and stylus are not yet verified.
- The canvas itself is not readable by screen readers; the layers panel is the text view of the document.

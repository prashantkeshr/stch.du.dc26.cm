# Dhurta Sketch

<img src="public/icons/icon-192.png" alt="Dhurta Sketch emblem" width="96">

One canvas. Every creative possibility.

A local-first creative canvas: drawing, shapes, text, images and layouts in one document. No account, no
server. Design notes are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Install and run

### Requirements

- [Node.js](https://nodejs.org) 22 or newer, with npm
- [Git](https://git-scm.com)
- Microsoft Edge, only for the browser tests

### Clone

```powershell
git clone https://github.com/prashantkeshr/stch.du.dc26.cm.git dhurta-sketch
```
```powershell
cd dhurta-sketch
```

### Install

```powershell
npm install
```

### Run

```powershell
npm run dev
```

Open http://localhost:5440.

### Build

Type-checks and writes the static site into `dist/`.

```powershell
npm run build
```
```powershell
npm run preview
```

Open http://localhost:5441 to try the built site.

### Test

Unit and storage tests (Vitest):

```powershell
npm test
```

Browser tests against the build, in the installed Microsoft Edge:

```powershell
npm run build
```
```powershell
npm run e2e
```

### Deploy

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
- Dashboard: sheet presets, templates, search, sort, categories, rename, duplicate, delete, import, storage use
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

- Ease of use: selection toolbar, quick-add connected shapes, command search (Ctrl+K), first-run tips,
  drag from the shape library with search and favourites, equal-spacing guides, recent colours and screen
  colour picker, copy and paste style, custom tool keys, back up and restore all projects
- Partial eraser, tapered ink, pentagon and hexagon recognition, hand-placed connector bends, tree and radial
  layouts, blur, blend modes, shape masks, text on a path, component copies across pages
- Pictures: filters, adjustments, crop, plain-background removal
- Interface design: frame auto layout, colour styles, click-through prototype links, export frames as one HTML file
- Presentation mode with timer; PDF export to A3, A4, Letter or Legal
- Diagram from text (arrows or indented outline) and colour ideas, both worked out in the browser
- draw.io import (first page, uncompressed files) and export

- Fonts: add your own font files, use installed fonts (where the browser allows), style single words
- Tables with paste from spreadsheets; hand-drawn outlines; business process, cloud and floor-plan shapes
- Comment pins, dot voting and a workshop timer
- Web links, attached files, audio and video
- PDF import (each page becomes a frame to draw over, up to 50 pages); PDF export with searchable text
- SVG as editable shapes; Excalidraw drawings and libraries
- Frame resize rules, component variants, saved text and spacing styles
- Slide transitions and entrance animations; 20 templates
- Picture retouching: paint, erase, clone, heal, box, freehand and colour selections

**Planned**
- Smarter background removal
- Plugins, and Web Workers for very large documents

**Unsupported for now**: real-time collaboration, cloud sync, accounts, AI services that need a server or an
API key, editable vectors from raster media.

## Known limitations
- An imported PDF page is a picture to draw over; its original words cannot be edited.
- Searchable text in exported PDFs covers Western characters only; other scripts show but cannot be searched.
- SVG export embeds fonts you added, but only names the bundled and computer fonts.
- Editable SVG import keeps shapes, paths and basic text; gradients become one colour, and clips and filters are dropped.
- Excalidraw files arrive on a new page; libraries are not added to the shape panel.
- Words can differ in weight, slant, underline, colour and font, but not in size.
- Component variants match parts by name.
- Clone and heal work on the picture itself, not on layers above it; undo inside the editor keeps 10 steps.
- A board of thousands of objects is slower when all of it is on screen at once.
- Right-angle routing considers up to 40 nearby shapes and does not keep connectors apart from each other.
- Boolean operations and node editing do not apply to diagram-library shapes, images or text.
- A linked copy cannot be resized or rotated, and parts added, moved or deleted inside it revert to the main component.
- Pressure brushes simulate pressure from speed when no stylus is used.
- Resizing a multi-selection that contains rotated objects is approximate when stretched unevenly.
- Pasting between projects does not carry images.
- Only the single-letter tool shortcuts can be changed.
- Picture adjustments and blur rely on canvas filters, which Safari may not apply.
- Background removal only clears an even colour that reaches the edges.
- The HTML export approximates text wrapping and needs the same fonts on the viewing computer.
- draw.io import keeps words and basic styles; special draw.io shapes arrive as rectangles.
- Tested in Edge/Chromium. Firefox, Safari, real touch devices and stylus are not yet verified.
- The canvas itself is not readable by screen readers; the layers panel is the text view of the document.

## Sharing and drawing

- **Share** packs the whole board into the part of the link after `#`, which browsers do not send to any server. It offers a QR code (a lighter copy without pictures when the board is large) and an optional password. Anyone holding an unlocked link can open a copy.
- Pencil brushes include pressure, calligraphy, tapered, pencil grain, crayon, airbrush and neon. Brush, thickness, strength and eraser size sit on the canvas while the tool is active.
- In dark mode an unpainted page is charcoal graph paper (pure black and dots are choices under Canvas) and near-black ink is shown light; exports are unchanged.

## Writing, pictures and checks

- **Write by hand:** a writing pad under any text box (or the signature button in the tool rail) types what you write. Where the browser has its own handwriting recogniser it is used; otherwise a built-in reader handles printed letters and digits written with a small gap between them. It does not read joined-up writing, it only knows English letters, digits, hyphen and full stop, and correcting a word teaches it your shapes (stored on this device).
- **Icons and stickers:** searchable icons arrive as editable shapes.
- **Light, colour and detail:** exposure, tone curve, temperature, tint, sharpening, noise reduction and grain on any picture.
- **Check board:** near-miss alignment, tiny or faint text, simple writing slips, font pairs and fitting text to a box.
- **Presenting:** optional device frame, and a hover colour for clickable shapes.

## Creative and office tools

- **Materials:** eleven patterns and textures for any closed shape; lined, squared, dotted, isometric, music and storyboard paper; fill bucket; mirrored and mandala drawing; saved pens; laser pointer.
- **Content:** column, bar, line, pie and donut charts from typed or pasted rows; brand kit (colours, fonts, logo); copies of a frame in other sizes; speaker notes.
- **Boards:** swimlanes, fold-away frames, your own saved shapes, sticky notes arranged by colour or hidden for private idea gathering, every page of a draw.io file.
- **Capture:** pen strokes to typed text, scribble to delete (off by default), camera scan with perspective correction.
- **Publishing:** PowerPoint (each frame a picture slide, with notes), animated GIF, CSS for a selected object, light and dark values for colour styles.
- **Photos:** push (liquify) brush, remove a selection and fill it in, perspective correction, adjustments you can reopen.
- **Customising:** accent colour, which tools show, toolbar side, remembered panel layout, Alt+1 to Alt+4 for commands.

Limits: the PowerPoint file has been checked for structure but not opened in PowerPoint; GIFs use 256 colours and do not include entrance animations; filling in a removed area works on small objects against plain surroundings, not complex scenes.

## More tools

- **Drawing and photo:** smudge and blur brushes, levels, vignette, duotone, histogram, apply one adjustment to several pictures, knife, picture tracing, shaped brush tip, ruler, protractor, arcs, offset, stroke to shape, measurements.
- **Text:** find and replace (Ctrl+H), highlight, superscript, subscript and links on words, columns, footers with page numbers, repeat objects on every frame.
- **Insert:** callouts and extra shapes, QR codes, Code 128 barcodes, simple equations, calendars, Gantt charts, device mock-ups.
- **Motion and presenting:** replay how a page was built, save it as WebM video, set when an object appears, record screen or voice, spotlight.
- **Voice and libraries:** voice typing (uses the browser speech service, asked before listening), read aloud, export and import My shapes.

Limits: equations are written as one line of characters, not typeset; replay follows stacking order, not the exact time each thing was drawn; video and recording depend on the browser.

Not built: plugins, vector networks, live shared libraries, automatic (AI) background removal, translation, joined-up or non-English handwriting without a browser recogniser, and anything needing a server (live co-editing, accounts, cloud sync, AI generation).

## Access, filters and styling

- **Access:** reach, move, resize, turn and type in objects from the keyboard; selection is announced; skip link, high contrast, three interface sizes, Alt+1 to 9 for your own commands.
- **Photos:** filter gallery with previews and strength, curves per channel, colour balance, selective colour, show original, saved filters, dodge, burn, sponge and red-eye brushes, photo grids, replace picture.
- **Ease:** layer search, Undo on delete messages, searchable help, tool hints, colour picker with hex, opacity and saved swatches, press-and-hold menu on touch, a phone tool bar that fits.
- **Design:** flip, slant, lock proportions, per-corner radius, second fill and line, line inside or outside, inner shadow, angular gradient, justified and vertically placed text, outline, glow, curve presets, word size, reactions, select same, outline view and pixel preview, sums in number boxes.

Limits: an angular gradient exports to SVG as a straight one; justified text stays ragged in browsers without canvas word spacing; slant turns a shape into a path.

## Pen, tablet and picture tools

- **Pen and touch** (main menu): pressure feel, pen-only drawing, tilt, finger-tap undo and redo, test patch. A pen's eraser end erases; its side button moves the page.
- **Retouch:** fill, gradient, bloat, pinch, twirl, brush strength and hardness, combined, inverted and soft-edged selections.
- **Pictures:** turn, straighten, resize, crop to a shape.
- **Also:** undo history list, shadow styles.

## Layers, photo merging and files

- **Retouch:** layers, masks, adjustment layers, brush presets and tips, pattern stamp, history brush, magnetic lasso.
- **Pictures:** mesh warp and perspective, panorama, focus stack, HDR merge.
- **Files:** open and save PSD, export many PNGs at once.
- **Also:** recorded actions, turning the view, joined points, add-on packs, Hindi menus.

Limits are listed in `docs/feature-gaps.md`.

## Erasing and cutting parts

- **Eraser** (E): a whole item, or just the part rubbed, on shapes, text, pictures and drawings.
- **Cut tool** (X): outline an area freehand, as a box or an oval, then erase it, lift it out or keep only it.
- **Restore erased parts** brings holed shapes, text and pictures back. Strokes split by the eraser come back with Undo.

## Topic pages

The pages under `public/*/index.html` and `public/sitemap.xml` are written by `node scripts/pages.mjs`. Edit that file, run it and commit the result.

## Contact

[contact@dhurta.org](mailto:contact@dhurta.org)

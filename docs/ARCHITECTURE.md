# Dhurta Sketch — Architecture

One canvas, one document model, many tools. Static-first: everything runs in the browser.

## 1. Intent
A professional, local-first visual workspace where drawings, shapes, text, images and layouts live on the
same infinite canvas. Releases ship incrementally; a feature is listed as done only when it works.

## 2. Approaches considered (rendering)

| Approach | Gain | Cost | Verdict |
|---|---|---|---|
| Konva / react-konva | Ready-made handles and events | Its node tree duplicates the document model; SVG export needs a second renderer anyway | Rejected |
| SVG DOM for everything | Native vectors and hit testing | DOM cost grows badly with thousands of strokes; weak path to raster/WebGL editing | Rejected |
| **Own Canvas 2D renderer over a pure model** | One code path for screen, PNG/PDF and thumbnails; culling under our control; no dependency | We write hit testing and handles | **Chosen** |

SVG export is a second, small serializer over the same model (`src/export/svg.ts`).

## 3. Document model (`src/model`)
- `Doc { schema, id, name, pages[], activePageId, assets }`
- `Page { id, name, background, objects: Record<id, Obj>, order: id[] }`
- Every object: stable `id`, `type`, `parentId`, `x y width height` in **world** coordinates, `rotation`
  (degrees about the centre), `visible`, `locked`, `opacity`, `fill`, `stroke`, `meta`.
- Containers (`group`, `frame`) hold `children: id[]`; array order is z-order. Group bounds are derived.
- `line`, `arrow`, `path` store points normalised to their box, so every transform is just a box transform.
- Images reference an asset id. Source blobs are stored once and never rewritten (non-destructive).
- Unknown object types survive load and save, and draw as a labelled placeholder.
- World coordinates keep hit testing and rendering free of matrix chains. The cost is that moving a
  container also writes its descendants, which `commands` handles in one place.

## 4. Editing commands and undo (`src/store`)
Objects are immutable. A command is a pure function `Page -> Page`. `commit(fn)` records the previous
document reference; unchanged objects are shared, so a step costs one map copy. Gestures use
`begin / preview / end`, giving one undo step per drag. History holds 200 steps.

## 5. Rendering (`src/render`)
Two stacked canvases: **scene** (redrawn when document or viewport changes, at most once per frame) and
**overlay** (selection, handles, guides, marquee). Objects outside the viewport are culled using bounds
cached per immutable object in a `WeakMap`. A spatial index and tile caching are planned for very large
documents; the current cull is a linear scan.

## 6. Storage and serialization (`src/storage`, `src/export/project.ts`)
IndexedDB via Dexie: `projects` (list metadata + thumbnail), `docs`, `assets` (blobs), `versions`.
Autosave is debounced and flushed when the tab hides. A revision number stops two tabs from silently
overwriting each other. Files: `.dsketch.json` (assets as data URLs) and `.dsketch.zip`
(document + asset files). Imports are validated field by field and migrated by schema number.

## 7. Media: Senses integration (`src/media/senses.ts`)
Optional, and only when the Media panel is opened. Tag results come from `senses.dhurta.org/data/pb/…`
(static JSON, CORS open); image bytes come from the Pixabay CDN. A chosen image is downloaded into local
asset storage, so the project works offline and exports cleanly. Senses "vectors" are PNG renders, not
editable SVG. Images are under the Pixabay Content License; creator credit is kept with the asset.

## 8. Design system
Graphite neutrals, one ink accent (`#2f4fe0`, dark `#8098ff`), non-photo-blue guides (`#1fa6dd`).
Instrument Sans for UI. Lucide icons at 1.6 stroke. 4px grid, 5px control radius, panels separated by
single rules instead of cards and shadows. Light, dark and system themes.

## 9. Security
No backend, no keys, no eval (Paper.js is used without PaperScript). Build output carries a Content Security Policy. Imported SVG is sanitised
and only ever drawn as an image.

## 10. Module map
`model` · `store` (history, commands) · `render` · `export` · `storage` · `media` · `editor` (UI and
pointer interaction) · `dashboard` · `ui` (shared controls, theme).

## 11. Derived geometry and linked content
Some objects are computed from others. After every command the store runs two pure passes over the page:
`reroute` (connector points from what each end is attached to) and `syncComponents` (linked copies from
their main component). Unchanged objects keep their identity, so undo steps stay small, and renderers and
exporters see ordinary objects.

- Diagram shapes are SVG path data in one table (`model/shapes.ts`), shared by canvas, SVG and previews.
- Vector nodes are stored normalised to the box (`model/path.ts`); Paper.js is loaded only for boolean
  operations and is precached for offline use.

Later engines (image filters, prototype player) add object fields and modules; they do not add canvases.

## 12. Page passes and floating controls

After every edit the store runs, in order: connector routing, frame auto layout, linked-copy sync, routing
again, then a cross-page sync for copies whose main component is on another page. Each pass returns the same
object when nothing changed, so undo history only records real edits.

Controls drawn over the canvas (selection toolbar, quick-add, tips) must be listed in `onControl` in
`Canvas.tsx`, or the canvas's native pointer listeners take their clicks.

## 13. Files inside a project

`doc.assets` lists every stored file: pictures, fonts, sound, video and attachments. The type is read from
the file's first bytes, never from its name. Fonts load through `FontFace`; sound and video play from
`blob:` addresses (`media-src blob:`); any other attachment is only ever offered as a download.

## 14. Imports and drawing detail

SVG (`export/svgImport.ts`) and Excalidraw (`export/excalidraw.ts`) are converted to ordinary objects, so
nothing in the source file runs. PDF pages are rendered by pdf.js, loaded on demand with its worker from
this origin. The editor canvas passes its zoom to the renderer, which skips wobbly outlines and lettering
too small to see; exports always draw everything.

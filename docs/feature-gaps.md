# Dhurta Sketch: what is still missing

## 2027-01-02: current list

Check the code before trusting any list below; older sections name things that have since been built.

Already there, though easy to miss: straight-edge ruler (drawing aids and shape library), linked copies
(components), resize rules for frames, "Show original" in picture adjustments.

Added today: ruler moved with the pen, colours from a picture, text wrapping around what is on top,
GIF and video to animation frames, DXF, PDF-carrying Illustrator files and AVIF import, Hindi for new words.

Added later the same day: highlighter colours and gradients, gradient ink on paint layers, GIF import in
every browser, up to 240 frames, wrapping in columns and turned boxes, DXF blocks, dimensions and hatching,
PSD type layers as editable text.

Only partly done:
- Text wrapping: rectangles around things, and not while typing.
- GIF and video: at most 240 frames (fewer for a large GIF), video at eight a second, no sound.
- DXF: no line types, layer colours or 3D.
- PSD: type keeps its words, size, colour and alignment, not its font or mixed styles; turned or warped type and
  layer effects arrive as pixels. Tested with files made here, not with files from Photoshop.
- Camera RAW preview only, CMYK without a printer profile.

Added after approval: English spelling suggestions in Check board (the `dictionary-en-gb` word list) and HEIC
photos (`libheif-js`, LGPL-3.0, shipped unchanged as its own file). Both are downloaded only on first use.

- Spelling: British English only, checked in Check board and not underlined while typing; table cells and
  comments are not checked.
- HEIC: the first picture of a file only, saved as JPEG; camera details are not carried over. Tested with a
  picture made by Windows, not one from a phone.

Not built: EPS, Figma and Sketch files, spot colours.

Needs a server, AI model or payment: live co-editing, accounts and sync, AI generation and background
removal, translation, stock libraries that need a key.

## 2026-12-31

Built: drawing with code (a small Python-like language of our own, CSS drawings), Mermaid, DOT and PlantUML sequence diagrams, GeoJSON maps with colouring from a table, pins, routes and a scale bar, turnable 3D solids, depth for flat shapes, isometric guide, wet paint, brush scatter, picture and .abr brush tips, colour wheel, onion skin and frames to GIF, figure and head references, layer folders, quick selection, channels, a draggable curve and live filters on layers, TIFF in and out, camera RAW previews, CMYK TIFF, PSD folders and masks, warped lettering, mesh gradients.

Only partly built:

- Camera RAW: opens the preview picture the camera saved inside the file. The sensor data is not developed.
- CMYK: a TIFF converted by the simple formula, without a printer colour profile.
- PSD: text and effects are carried as pixels. Folders are one level on export. Masks are written only for retouched pictures that are not turned, flipped or cropped.
- Layer folders show and hide together; a folder has no opacity or blend of its own.
- Warped lettering, mesh gradients and solids are placed as pictures or shapes and cannot be re-opened in their dialog.
- Diagram and drawing languages cover the common parts only.
- The figure is flat (2D), with angles set per limb.
- .abr: picture brushes only, not Photoshop's computed round brushes or brush settings.

Still missing: ready-made world, country and state maps (they need map data to be added, with official boundaries for a published India map), full vector networks, code plugins (none by design; data-only add-on packs exist).

Not tested: files from real Adobe apps or cameras (.abr, RAW and PSD were tested with files made here), a real phone, a stylus, Safari, Firefox.

## Devices and Photoshop-style tools (2026-12-26, evening)

Built: pen pressure feel, pen eraser end, side button to move, tilt for the pencil, pen-only drawing, two and three finger tap for undo and redo, pen test patch, brush strength and hardness, fill, gradient, bloat, pinch, twirl, add/take away/invert/soft-edge selections, turn, straighten and resize pictures, crop shapes, undo history list, shadow styles.

Built next: picture layers with masks and adjustment layers, brush presets and tips, pattern stamp, history brush, magnetic lasso, patch-based "remove and fill in", mesh warp and perspective for pictures, PSD import and export, batch export, recorded actions, turning the view, brush outline, joined points, data-only add-on packs, Hindi menus and tool names.

Limits that remain:
- Warp works on pictures only; text has curve presets, not free warp.
- PSD: 8-bit RGB pixel layers. Groups, text, effects and layer masks are not carried over.
- Panorama assumes level, left-to-right views; focus stack and HDR assume the camera did not move.
- Actions record colour, line, shadow, size, turn and movement of one object, not every command.
- Joined points are shared ends in one path object, not Figma's full vector networks (no per-region fills).
- Add-ons are data packs; there is no code plugin system, by design.
- Hindi covers menus and tool names only; dialogs and side panels are in English.

Needs a server or AI model, so out of scope: generative fill, subject selection by AI, live collaboration, cloud libraries.

**Update, later on 2026-12-26:** sections 1 to 4 below were then built (local commits, not pushed). Still open:
vector networks, plugins, live shared libraries, stroke caps beyond round, real spelling and grammar
suggestions, Web Workers, languages other than English, full rebinding of every shortcut, the canvas as a
screen-reader document (selection is announced; the drawing is not read out), and everything in section 6.
The sections below describe the app **before** that work.

Checked 2026-12-26 against the live build (`23429db`): code search, the README, and a short measurement of the
live site in Edge at laptop (1366 x 768) and phone (390 x 844) size. The seven apps are compared from general
knowledge of them, not from trying each one today. "Missing" means not found in the code.

## 1. Filters and photo editing (Pixelmator Pro, Canva)

Today: 6 one-tap filters (black and white, sepia, vivid, muted, warm, cool), 7 sliders, and an adjustments
window (exposure, three-point curve, temperature, tint, sharpen, noise reduction, grain, levels, vignette,
duotone).

- A filter gallery with a small preview of each filter, and a strength slider per filter
- Effects: pixelate, mosaic, posterise, threshold, emboss, edge detect, halftone, glitch, motion blur,
  zoom blur, tilt-shift, bokeh-style blur, film looks, gradient map
- A real curves editor with draggable points and separate red, green and blue channels
- Colour balance and selective colour (change only one colour range)
- Before/after compare
- Dodge, burn, sponge and red-eye brushes
- Replace a picture while keeping its size, crop and effects
- Saving your own filter preset
- Collage and photo-grid frames you drop pictures into

## 2. Drawing and design tools (Figma, Canva, Freeform, Excalidraw)

- Flip shapes, text and groups (flip buttons exist for pictures only)
- Skew
- Inner shadow
- More than one fill or stroke on an object; stroke inside/centre/outside
- A different radius for each corner
- Angular (conic) gradient
- Text outline, glow and curved-text presets (text on a path exists)
- Justified text and top/middle/bottom alignment in a box
- Different sizes for words in one box
- Lock proportions switch in the side panel (Shift-drag works)
- Select all objects with the same colour or type
- Outline view and pixel preview
- Typing sums into number boxes, and dragging a label to change a value
- Emoji reactions (Miro, Freeform)
- Vector networks, plugins, live shared libraries (Figma)

## 3. Accessibility

Good already: every control checked has a name, no text under 12px, visible focus outline, reduced motion
respected, menus and command search work with arrow keys, messages are announced.

Missing or weak:

- Objects on the canvas cannot be reached one by one with the keyboard (Tab only grows mind maps)
- The canvas is not read by screen readers; selecting or moving something is not announced
- After closing the main menu with Escape, keyboard focus is lost instead of returning to the button
- No high-contrast theme, and no support for Windows high-contrast mode
- No setting for larger interface text or buttons
- Colour swatches are 20px (below the 24px minimum); 12 controls on the laptop layout are under 24px
- On phone, buttons are under the 44px size recommended for fingers (all 37 measured)
- No "skip to canvas" link and no page heading in the editor
- Only the single-letter tool keys can be changed
- English only

## 4. Friendliness and interaction

- A search box for layers
- Undo button on the pop-up message after a delete or big change
- A short guided tour per tool, and a searchable help page (today: four first-run tips and a shortcut list)
- Preview of a colour, font or filter on hover before applying it
- A colour picker of our own with hex, opacity and saved swatches (today the browser's picker)
- A phone layout made for thumbs: bottom sheets instead of a sideways-scrolling tool row
- Radial or long-press quick menu for touch and stylus

## 5. Smart and quality items from your prompt

- Real spelling and grammar suggestions (today: simple checks plus the browser's underline)
- Web Workers for heavy work; speed with thousands of objects
- Firefox, Safari, real phones, tablets and stylus are untested
- Voice typing, read aloud, screen recording are untested
- PowerPoint export never opened in PowerPoint

## 6. Cannot be done without a server, AI model or payment

Live co-editing, follow presenter, accounts, cloud sync, AI image or design generation, AI background
removal, translation, shared team libraries, stock libraries that need a key.

## Suggested order

1. Accessibility (section 3)
2. Filters and photo editing (section 1)
3. Friendliness and the phone layout (section 4)
4. Design tools (section 2, without vector networks and plugins)

// Writes the topic pages and the sitemap into public/. Run after editing: node scripts/pages.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const SITE = 'https://sketch.dhurta.com/';
const PRODUCTS = JSON.parse(readFileSync('src/products.json', 'utf8'));
const PAGES = [
  {
    slug: 'online-sketchpad', nav: 'Sketchpad',
    title: 'Online sketchpad with pen and stylus support | Dhurta Sketch',
    description: 'A free online sketchpad with an infinite canvas, nine brushes, pen pressure and shape correction. No account, and your drawings stay in your browser.',
    h1: 'Online sketchpad',
    intro: 'Open a blank canvas in your browser and start drawing. There is nothing to install and no account to create.',
    parts: [
      ['Drawing tools', ['Pencil and highlighter with pen, brush, calligraphy, marker, tapered ink, pencil grain, crayon, airbrush and neon brushes.', 'An eraser that removes a whole item or just the part you rub.', 'A fill bucket, a laser pointer and symmetry for mirrored drawing.']],
      ['Pen, stylus and writing pad', ['Pressure changes the line with a stylus that reports it.', 'The eraser end of a pen erases, and two or three finger taps undo and redo.', 'Write by hand under a text box and have it typed. The built-in reader handles printed English letters and digits.']],
      ['How to begin', ['Choose Infinite canvas or Sketch on the start page.', 'Press P for the pencil and draw.', 'Use Export to save a PNG, JPG, SVG or PDF.']],
    ],
  },
  {
    slug: 'photo-editor', nav: 'Photo editor',
    title: 'Free photo editor with layers, cut out and retouch | Dhurta Sketch',
    description: 'Edit photos in your browser: filters, curves, layers with masks, clone and heal, lasso selections, erase or cut out any part, and open or save PSD files.',
    h1: 'Photo editor in your browser',
    intro: 'Add a picture to the canvas and edit it on your own device. The picture is not uploaded to be edited.',
    parts: [
      ['Retouching', ['Paint, erase, clone and heal brushes.', 'Box, freehand, magnetic and colour selections, and a patch-based remove and fill in.', 'Layers with masks and adjustment layers.']],
      ['Cutting out', ['Draw around any area, freehand or as a box or oval.', 'Erase it, lift it out as its own piece, or keep only that part.']],
      ['Colour and effects', ['Filters, curves, levels and colour adjustments.', 'Turn, straighten, resize, crop to a shape, warp and change perspective.']],
      ['Files', ['Open and save PSD files with 8-bit RGB pixel layers. Text, groups and effects are not carried over.', 'Export many pictures at once.']],
    ],
  },
  {
    slug: 'diagram-maker', nav: 'Diagrams',
    title: 'Online diagram maker: flowcharts, UML and mind maps | Dhurta Sketch',
    description: 'Make flowcharts, UML class diagrams, mind maps, sticky note boards and tables, with connectors that stay attached when you move things.',
    h1: 'Diagram maker',
    intro: 'Boxes, arrows and notes on a canvas with no edges, starting from a template or from nothing.',
    parts: [
      ['What you can make', ['Flowcharts and decision flows.', 'UML class diagrams and business process diagrams.', 'Mind maps that grow with Tab and Enter.', 'Sticky note boards, tables pasted from a spreadsheet, and floor plans.']],
      ['Connectors and layout', ['Connectors stay joined to their shapes as you move them.', 'Snapping, alignment guides, grouping and frames keep things tidy.']],
      ['Sharing', ['Export as an image, PDF or PowerPoint.', 'Share a board as a link or QR code. The board travels inside the link.']],
    ],
  },
  {
    slug: 'vector-design', nav: 'Vector design',
    title: 'Vector design and UI mockup tool in the browser | Dhurta Sketch',
    description: 'Draw vector paths with a pen tool, combine shapes, build reusable components, lay out interface screens and export clean SVG.',
    h1: 'Vector design and interface mockups',
    intro: 'Shapes, paths, text and frames for posters, social posts, presentations and screen designs.',
    parts: [
      ['Vector tools', ['A Bézier pen tool with node editing.', 'Union, subtract and other shape combinations.', 'Gradients, patterns, shadows, line ends and corner styles.']],
      ['Screens and systems', ['Frames for phone and web page sizes.', 'Components with linked copies, colour styles and automatic layout.', 'A presentation mode with a timer.']],
      ['Export', ['SVG, PNG, JPG, PDF and PowerPoint.']],
    ],
  },
  {
    slug: 'help', nav: 'Help',
    title: 'Help and questions | Dhurta Sketch',
    description: 'Where projects are saved, how to back them up, how to use Dhurta Sketch offline, the main keyboard shortcuts and what it cannot do.',
    h1: 'Help and common questions',
    intro: 'Short answers about saving, offline use, shortcuts and limits.',
    parts: [
      ['Where are my projects saved?', ['In this browser, on your device. Clearing the site’s data deletes them, so use Back up all on the start page for copies you care about.']],
      ['Does it work offline?', ['Yes. After one visit the app opens without a connection. Searching online pictures needs the internet.']],
      ['Which keys should I know?', ['V select, P pencil, E eraser, X cut tool, R rectangle, T text.', 'Ctrl+K searches every command, and ? lists the shortcuts, where you can change them.']],
      ['How do I erase part of a shape or picture?', ['Choose the eraser and Just the part rubbed, or choose the cut tool and draw around the area. Restore erased parts brings holed shapes and pictures back.']],
      ['Can it open iPhone photos and check spelling?', [{ html: 'Yes. A HEIC photo opens like any picture, and Check board can check English spelling. The first use downloads what it needs; nothing you make is sent anywhere. HEIC photos are read by <a href="../licences/libheif.txt">libheif (LGPL-3.0)</a>, which builds on the <a href="https://www.gnu.org/licenses/gpl-3.0.html" rel="noopener">GNU GPL 3</a> (<a href="https://github.com/catdad-experiments/libheif-js" rel="noopener">source</a>), and spelling uses the <a href="../licences/dictionary-en-gb.txt">SCOWL British English word list</a>.' }]],
      ['What can it not do?', ['There is no live co-editing, account or cloud sync, and no AI image generation or AI background removal.']],
    ],
  },
  {
    slug: 'privacy', nav: 'Privacy',
    title: 'Privacy: what stays on your device | Dhurta Sketch',
    description: 'Dhurta Sketch has no accounts. Projects are stored in your browser. Here is exactly when the app contacts another server.',
    h1: 'Privacy',
    intro: 'Your projects are made and stored on your own device. There is no account.',
    parts: [
      ['Kept on your device', ['Projects, pictures, version history, fonts and settings are stored by your browser.', 'The app has no advertising or analytics scripts.']],
      ['When something leaves your device', ['Loading the site: the files come from GitHub Pages, which as a web host sees your IP address.', 'Searching online pictures: your search words go to senses.dhurta.org, and images load from cdn.pixabay.com.', 'Downloading a ready-made map: the file comes from GitHub (raw.githubusercontent.com), which sees your IP address. Nothing from your project is sent.', 'Sharing: a board is packed into the link you copy. Whoever you send it to, and the service you send it through, receives it. Add a password for private work.']],
    ],
  },
];

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

const html = (p) => `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'none'; object-src 'none'; base-uri 'self'">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}">
<link rel="canonical" href="${SITE}${p.slug}/">
<link rel="icon" href="../favicon.ico">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Dhurta Sketch">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(p.description)}">
<meta property="og:url" content="${SITE}${p.slug}/">
<meta property="og:image" content="${SITE}og.jpg">
<link rel="stylesheet" href="../pages.css">
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Dhurta Sketch', item: SITE }, { '@type': 'ListItem', position: 2, name: p.nav, item: `${SITE}${p.slug}/` }] })}</script>
</head>
<body>
<header><a href="../"><img src="../logo.png" alt="" width="32" height="32"> Dhurta Sketch</a></header>
<main>
<h1>${esc(p.h1)}</h1>
<p>${esc(p.intro)}</p>
<p><a class="open" href="../">Open Dhurta Sketch</a></p>
${p.parts.map(([h, items]) => `<h2>${esc(h)}</h2>\n<ul>\n${items.map((i) => `<li>${i.html ?? esc(i)}</li>`).join('\n')}\n</ul>`).join('\n')}
</main>
<footer><nav aria-label="About Dhurta Sketch">
${PAGES.map((q) => `<a href="../${q.slug}/"${q === p ? ' aria-current="page"' : ''}>${esc(q.nav)}</a>`).join('\n')}
</nav>
<nav aria-label="More from Dhurta">
${PRODUCTS.map(([name, url]) => `<a href="${url}"${url === SITE ? ' aria-current="true"' : ''}>${name}</a>`).join('\n')}
<a href="mailto:contact@dhurta.org">contact@dhurta.org</a>
</nav></footer>
</body>
</html>
`;

for (const p of PAGES) {
  mkdirSync(`public/${p.slug}`, { recursive: true });
  writeFileSync(`public/${p.slug}/index.html`, html(p));
}
writeFileSync('public/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['', ...PAGES.map((p) => `${p.slug}/`)].map((s) => `  <url><loc>${SITE}${s}</loc></url>`).join('\n')}
</urlset>
`);

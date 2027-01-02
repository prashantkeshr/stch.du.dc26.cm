// Three ways of working, each showing fewer tools and menu entries, and one that shows them all.
// Nothing is taken away: keys and command search reach every tool in every mode.

export const MODES = ['board', 'sketch', 'studio'] as const;
export type Mode = (typeof MODES)[number] | 'all';
export const MODE_NAMES: [Mode, string][] = [['board', 'Whiteboard'], ['sketch', 'Sketch'], ['studio', 'Studio'], ['all', 'Everything']];

/** Newcomers start on the whiteboard; people who already use the app keep what they know. */
export const firstMode = (returning: boolean): Mode => (returning ? 'all' : 'board');
/** The tool in hand after switching. */
export const MODE_TOOL: Record<(typeof MODES)[number], 'select' | 'pencil'> = { board: 'select', sketch: 'pencil', studio: 'select' };

const RAIL: Record<(typeof MODES)[number], string[]> = {
  board: ['select', 'pan', 'pencil', 'highlighter', 'eraser', 'laser', 'rect', 'ellipse', 'line', 'arrow', 'text', 'sticky', 'connector', 'frame', 'image', 'shapes', 'icons', 'media', 'layers'],
  sketch: ['select', 'lasso', 'pan', 'pencil', 'highlighter', 'paint', 'eraser', 'bucket', 'rect', 'ellipse', 'line', 'text', 'image', 'handwriting', 'layers'],
  studio: ['select', 'lasso', 'pan', 'pencil', 'paint', 'eraser', 'cutter', 'bucket', 'rect', 'ellipse', 'polygon', 'star', 'line', 'arrow', 'pen', 'text', 'image', 'icons', 'media', 'layers'],
};
export const inRail = (mode: Mode, tool: string): boolean =>
  MENU_TOOLS[tool] ? inMenu(mode, MENU_TOOLS[tool]) : mode === 'all' || RAIL[mode].includes(tool);

/** Toolbar buttons that do what a menu entry does; each shows in the same modes as its entry. */
export const MENU_TOOLS: Record<string, string> = {
  table: 'Insert table', textDiagram: 'Diagram from text', chart: 'Chart from data', maps: 'Maps', code: 'Draw with code', solid: '3D shapes and depth', figure: 'Figure and head references', make: 'Insert and make',
  warp: 'Warp text', mesh: 'Mesh gradient', trace: 'Trace picture into shapes', cut: 'Cut with selected line', find: 'Find and replace', colours: 'Colour ideas', brand: 'Brand kit',
  comment: 'Add comment', timer: 'Timer and voting', reference: 'Reference picture', motion: 'Replay, video and recording', scan: 'Scan with camera', voice: 'Voice typing', psd: 'Import a PSD', print: 'Print',
};

const B = ['board'], S = ['sketch'], P = ['studio'], BS = ['board', 'sketch'], BP = ['board', 'studio'], SP = ['sketch', 'studio'], ANY = ['board', 'sketch', 'studio'];
/** Menu entries that belong to some modes only. An entry not listed here shows in all of them. */
export const MENU: Record<string, string[]> = {
  'Present frames': B, 'Export frames as a web page': B, 'Attach a file, audio or video': B, 'Add comment': B, 'Timer and voting': B, 'Insert table': B,
  'Diagram from text': B, 'Import draw.io or Excalidraw': B, 'Export page for draw.io': B, 'Chart from data': B, 'Arrange notes by colour': B, 'Show note words': B, 'Hide note words': B,
  'Save selection to My shapes': B, 'Export my shapes': B, 'Import shapes': B, 'Maps': B, 'Voice typing': B, 'Read aloud': B, 'Check board': B, 'Join into a network': BP,
  'Import a PDF': BP, 'Insert and make': BP, 'Find and replace': BP, 'Scan with camera': BP,
  'Turn drawing into text': BS, 'Pen and touch': BS, 'Colour ideas': ANY,
  'Figure and head references': S, 'Reference picture': SP, 'Replay, video and recording': SP, '3D shapes and depth': SP, 'Draw with code': ANY,
  'Export each as PNG (.zip)': SP, 'Import a PSD': SP, 'Export page as PSD': SP,
  'Import SVG as shapes': P, 'Brand kit': P, 'Export page as TIFF': P, 'Export page as CMYK TIFF': P, 'Join pictures as panorama': P, 'Focus stack pictures': P,
  'Merge exposures (HDR)': P, 'Actions': P, 'Cut with selected line': P, 'Trace picture into shapes': P, 'Warp text': P, 'Mesh gradient': P,
};
export const inMenu = (mode: Mode, label: string) => mode === 'all' || !MENU[label] || MENU[label].includes(mode);

/** The few tools on a phone's bottom bar; the rest are under All tools. */
export const PHONE: Record<Mode, string[]> = {
  board: ['select', 'pencil', 'eraser', 'rect', 'text', 'sticky'],
  sketch: ['select', 'pencil', 'highlighter', 'eraser', 'bucket', 'text'],
  studio: ['select', 'lasso', 'eraser', 'cutter', 'bucket', 'text'],
  all: ['select', 'pencil', 'eraser', 'rect', 'text', 'sticky'],
};

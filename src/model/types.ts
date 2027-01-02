import type { PaperKind, PatternKind } from './patterns';

export const SCHEMA = 1;

export type ObjType =
  | 'rect' | 'ellipse' | 'polygon' | 'star' | 'line' | 'arrow'
  | 'path' | 'text' | 'image' | 'frame' | 'group' | 'connector' | 'vector';

export interface Stroke {
  color: string;
  width: number;
  dash: 'solid' | 'dashed' | 'dotted';
  /** where the line sits on the edge; the middle when unset */
  align?: 'inside' | 'outside';
  /** ends and corners; round when unset */
  cap?: 'butt' | 'square';
  join?: 'miter' | 'bevel';
}

export interface RunStyle { weight?: number; italic?: boolean; underline?: boolean; color?: string; font?: string; bg?: string; link?: string; script?: 'sup' | 'sub'; /** size relative to the rest of the box */ scale?: number }
export interface Run extends RunStyle { from: number; to: number }

export interface TextStyle {
  content: string;
  font: string;
  size: number;
  weight: number;
  italic: boolean;
  underline: boolean;
  align: 'left' | 'center' | 'right' | 'justify';
  /** text boxes only */
  valign?: 'middle' | 'bottom';
  /** words flow round what is drawn above the box */
  wrapAround?: boolean;
  /** worked out while drawing, never saved: where the words must not go */
  holes?: { x: number; y: number; width: number; height: number }[];
  /** worked out while drawing: where a column of wrapped text ends */
  boxHeight?: number;
  outline?: { color: string; width: number };
  glow?: string;
  lineHeight: number;
  letterSpacing: number;
  list: 'none' | 'bullet' | 'number';
  columns?: number;
  /** label colour inside shapes; text objects use their fill */
  color?: string;
  /** parts styled differently from the rest */
  runs?: Run[];
}

export type Side = 'auto' | 't' | 'r' | 'b' | 'l';
export interface ConnEnd { x: number; y: number; id?: string; side?: Side }
export type Head = 'none' | 'arrow' | 'triangle' | 'triangle-filled' | 'diamond' | 'diamond-filled' | 'circle' | 'one' | 'many';
export interface Conn { a: ConnEnd; b: ConnEnd; route: 'straight' | 'elbow' | 'curved'; startHead: Head; endHead: Head; via?: { dx: number; dy: number } }

/** Anchor point and optional Bézier handles, all normalised to the object's box. */
export interface PathNode { u: number; v: number; in?: [number, number]; out?: [number, number] }
export interface SubPath { nodes: PathNode[]; closed: boolean }
/** Colour of one area enclosed by a network: its border segments and a point inside, as shares of the box. */
export interface RegionFill { edges: string; at: [number, number]; fill: string }

export const BLENDS = ['multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'] as const;
export type Blend = (typeof BLENDS)[number];

export interface Adjust { brightness?: number; contrast?: number; saturation?: number; hue?: number; grayscale?: number; sepia?: number; invert?: number }
export interface Crop { x: number; y: number; w: number; h: number }

export interface AutoLayout { direction: 'row' | 'column'; gap: number; padding: number; align: 'start' | 'center' | 'end'; hug: boolean; gapToken?: string; paddingToken?: string }
export type Pin = 'start' | 'end' | 'both' | 'center' | 'scale';
export interface TypeValues { font: string; size: number; weight: number; italic: boolean; lineHeight: number; letterSpacing: number }
export interface TextToken extends TypeValues { id: string; name: string }
export interface SpaceToken { id: string; name: string; value: number }
export interface Token { id: string; name: string; color: string; /** value used when the drawing is switched to dark */ dark?: string }

export interface Gradient { type: 'linear' | 'radial' | 'conic'; angle: number; stops: { at: number; color: string }[] }

export interface Obj {
  id: string;
  type: ObjType;
  name: string;
  parentId: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  visible: boolean;
  locked: boolean;
  opacity: number;
  fill: string | null;
  stroke: Stroke | null;
  radius?: number;
  /** rect only: top left, top right, bottom right, bottom left */
  corners?: [number, number, number, number];
  /** layers of a retouched picture; used while `flat` is still the picture shown */
  layers?: { flat: string; list: SavedLayer[] };
  /** parts rubbed or cut away */
  cuts?: Cut[];
  /** id of the object this one is painted inside */
  clipTo?: string;
  shadow?: boolean;
  /** how the drop shadow falls; the usual soft one when absent */
  shadowStyle?: { x: number; y: number; blur: number; color: string };
  innerShadow?: boolean;
  /** a second colour over the fill */
  fill2?: string;
  /** a second line showing outside the first */
  stroke2?: Stroke;
  /** polygon sides or star points */
  sides?: number;
  /** line, arrow, path: [u, v, pressure] normalised to the box */
  points?: number[][];
  /** path only: highlighter strokes blend with multiply */
  highlight?: boolean;
  /** diagram outline drawn inside the box instead of the plain rectangle */
  shape?: string;
  /** repeating marks drawn over the fill */
  pattern?: { kind: PatternKind; color: string; scale: number };
  /** overrides fill when present */
  gradient?: Gradient;
  /** main component (group or frame) */
  component?: boolean;
  /** on a linked copy's root: the main component */
  instanceOf?: string;
  /** on every part of a linked copy: the part it mirrors */
  sourceId?: string;
  /** properties changed on a linked copy */
  overrides?: string[];
  brush?: 'pen' | 'brush' | 'calligraphy' | 'marker' | 'taper' | 'pencil' | 'crayon' | 'airbrush' | 'neon' | 'beads' | 'shadow' | 'outlined' | 'glitter';
  conn?: Conn;
  /** vector only */
  paths?: SubPath[];
  regions?: RegionFill[];
  text?: TextStyle;
  assetId?: string;
  flipX?: boolean;
  flipY?: boolean;
  /** frame only */
  layout?: AutoLayout;
  /** frame: how this slide comes in */
  transition?: 'fade' | 'slide' | 'zoom';
  /** how the object appears on its slide */
  anim?: 'fade' | 'rise' | 'pop';
  /** text style the wording follows */
  typeToken?: string;
  /** frame children: what stays put when the frame is resized */
  pin?: { x: Pin; y: Pin };
  /** main components that can be swapped for one another share a set name */
  variant?: { set: string; name: string };
  /** colour style the fill follows */
  fillToken?: string;
  /** frame: what the speaker sees while presenting */
  notes?: string;
  /** prototype: fill shown while the pointer is over this */
  hoverFill?: string;
  /** prototype: frame shown when this is clicked */
  link?: string;
  /** rect only: a grid of words */
  table?: { cells: string[][]; header: boolean };
  /** web or mail address opened from the object */
  url?: string;
  /** a card for an attached file, held by assetId */
  media?: 'audio' | 'video' | 'file';
  /** dot votes from a workshop */
  votes?: number;
  /** outline drawn with a hand-drawn wobble */
  rough?: boolean;
  /** image only */
  adjust?: Adjust;
  /** image only: visible part, as fractions of the original */
  crop?: Crop;
  /** frame only: columns to line things up against */
  grid?: { columns: number; gutter: number; margin: number };
  /** softening radius in canvas units */
  blur?: number;
  blend?: Blend;
  /** group only: its bottom child clips the others */
  mask?: boolean;
  /** text only: line the characters follow, normalised to the box */
  curve?: number[][];
  /** frame and group */
  children?: string[];
  meta?: Record<string, unknown>;
}

export interface Comment { id: string; x: number; y: number; text: string; at: number; done: boolean }

export interface Page {
  id: string;
  name: string;
  background: string | null;
  /** ruling printed across the page */
  paper?: PaperKind;
  /** ticks this page stays on screen when played as a frame */
  hold?: number;
  /** lines pulled from the rulers */
  guides?: { axis: 'x' | 'y'; at: number }[];
  objects: Record<string, Obj>;
  order: string[];
  comments?: Comment[];
}

/** Points are fractions of the object's box; `r` is a fraction of its mean side. */
export interface Cut { pts: [number, number][]; r?: number; keep?: boolean }

export interface LayerStyle {
  stroke?: { color: string; width: number };
  shadow?: { color: string; x: number; y: number; blur: number };
  glow?: { color: string; blur: number };
  bevel?: { size: number };
}

export interface SavedLayer {
  name: string;
  visible: boolean;
  opacity: number;
  blend: 'normal' | Blend;
  asset?: string;
  mask?: string;
  adjust?: { brightness: number; contrast: number; saturation: number; invert: boolean; hue?: number; black?: number; white?: number; gamma?: number; shadows?: number; midtones?: number; highlights?: number; curve?: import('./effects').CurvePoint[] };
  style?: LayerStyle;
  filters?: Partial<import('./develop').Develop>;
  folder?: string;
  folderOff?: boolean;
  folderOpacity?: number;
  folderBlend?: 'normal' | Blend;
}

export interface AssetMeta {
  id: string;
  name: string;
  mime: string;
  width: number;
  height: number;
  credit?: string;
  source?: string;
}

export interface Doc {
  schema: number;
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  pages: Page[];
  activePageId: string;
  assets: Record<string, AssetMeta>;
  tokens?: Token[];
  /** which value of each colour style is showing */
  mode?: 'dark';
  textStyles?: TextToken[];
  spaces?: SpaceToken[];
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

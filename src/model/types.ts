export const SCHEMA = 1;

export type ObjType =
  | 'rect' | 'ellipse' | 'polygon' | 'star' | 'line' | 'arrow'
  | 'path' | 'text' | 'image' | 'frame' | 'group';

export interface Stroke {
  color: string;
  width: number;
  dash: 'solid' | 'dashed' | 'dotted';
}

export interface TextStyle {
  content: string;
  font: string;
  size: number;
  weight: number;
  italic: boolean;
  underline: boolean;
  align: 'left' | 'center' | 'right';
  lineHeight: number;
  letterSpacing: number;
  list: 'none' | 'bullet' | 'number';
}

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
  shadow?: boolean;
  /** polygon sides or star points */
  sides?: number;
  /** line, arrow, path: [u, v, pressure] normalised to the box */
  points?: number[][];
  /** path only: highlighter strokes blend with multiply */
  highlight?: boolean;
  text?: TextStyle;
  assetId?: string;
  flipX?: boolean;
  flipY?: boolean;
  /** frame and group */
  children?: string[];
  meta?: Record<string, unknown>;
}

export interface Page {
  id: string;
  name: string;
  background: string | null;
  objects: Record<string, Obj>;
  order: string[];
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

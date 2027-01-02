// Drawing references: a wooden-doll figure that can be posed, and a turnable head construction.
import { createObj } from './factory';
import { fromWorld, type WNode } from './path';
import type { Obj, Point } from './types';

/** Degrees. Limbs are measured from hanging straight down, turning toward the right of the page. */
export interface Pose { lean: number; neck: number; lUpper: number; lLower: number; rUpper: number; rLower: number; lThigh: number; lShin: number; rThigh: number; rShin: number }
const pose = (...v: number[]): Pose => ({ lean: v[0], neck: v[1], lUpper: v[2], lLower: v[3], rUpper: v[4], rLower: v[5], lThigh: v[6], lShin: v[7], rThigh: v[8], rShin: v[9] });
export const POSES: Record<string, Pose> = {
  Standing: pose(0, 0, -10, -6, 10, 6, -6, -4, 6, 4),
  Walking: pose(4, 0, 25, 45, -20, -5, -22, -40, 24, 14),
  Running: pose(14, 4, 55, 125, -50, 20, -30, -100, 50, 10),
  Sitting: pose(0, 0, 8, 60, 14, 70, 80, 5, 88, 8),
  Waving: pose(0, 5, -10, -6, 110, 170, -6, -4, 6, 4),
  Jumping: pose(0, 0, -130, -160, 130, 160, -35, -60, 35, 60),
};

const WOOD = '#d9b48a', EDGE = '#8a6a48';
const look = { fill: WOOD, stroke: { color: EDGE, width: 1.5, dash: 'solid' as const } };
const from = (p: Point, deg: number, len: number): Point => ({ x: p.x + Math.sin((deg * Math.PI) / 180) * len, y: p.y + Math.cos((deg * Math.PI) / 180) * len });

/** A rounded, tapering limb from one joint to the next. */
function limb(name: string, a: Point, b: Point, ra: number, rb: number): Obj {
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const arc = (c: Point, r: number, start: number): WNode[] => Array.from({ length: 7 }, (_, i) => ({ p: { x: c.x + Math.cos(start + (i * Math.PI) / 6) * r, y: c.y + Math.sin(start + (i * Math.PI) / 6) * r } }));
  return createObj('vector', { name, ...look, ...fromWorld([{ closed: true, nodes: [...arc(b, rb, angle - Math.PI / 2), ...arc(a, ra, angle + Math.PI / 2)] }]) });
}

/** A figure about `height` tall, seven and a half heads, with its hips at `at`. */
/** The direction of `to` from `a`, in the degrees a pose uses. */
export const reach = (a: Point, to: Point) => Math.round((Math.atan2(to.x - a.x, to.y - a.y) * 180) / Math.PI);
const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

export interface Bone { key: keyof Pose; from: Point; to: Point }
/** What a joint's setting becomes when its far end is dragged to `point`. */
export function dragBone(p: Pose, bone: Bone, point: Point, turn: number): Pose {
  const angle = reach(bone.from, { x: bone.from.x + (point.x - bone.from.x) / Math.max(0.2, Math.cos((turn * Math.PI) / 180)), y: point.y });
  return { ...p, [bone.key]: wrap(bone.key === 'lean' ? 180 - angle : bone.key === 'neck' ? 180 - p.lean - angle : angle) };
}

/** `turn` swings the figure away from the viewer: joints close up while limbs keep their thickness. */
export function figureObjects(p: Pose, at: Point, height: number, turn = 0): Obj[] {
  return build(p, at, height, turn).parts;
}
export function figureBones(p: Pose, at: Point, height: number, turn = 0): Bone[] {
  return build(p, at, height, turn).bones;
}

function build(p: Pose, at: Point, height: number, turned: number): { parts: Obj[]; bones: Bone[] } {
  const h = height / 7.5;
  const hips = at, chest = from(hips, 180 - p.lean, h * 2.1), shoulderAt = from(hips, 180 - p.lean, h * 1.95);
  const side = (c: Point, way: number, by: number) => from(c, way * 90 - p.lean * way, by);
  const parts: Obj[] = [], bones: Bone[] = [];
  const squash = (q: Point) => ({ x: at.x + (q.x - at.x) * Math.cos((turned * Math.PI) / 180), y: q.y });
  const join = (name: string, a: Point, b: Point, ra: number, rb: number) => limb(name, squash(a), squash(b), ra, rb);
  const bone = (key: keyof Pose, a: Point, b: Point) => bones.push({ key, from: squash(a), to: squash(b) });
  const arm = (name: string, way: number, upper: number, lower: number) => {
    const s = side(shoulderAt, way, h * 0.75), e = from(s, upper, h * 1.35), w = from(e, lower, h * 1.15);
    bone(way < 0 ? 'lUpper' : 'rUpper', s, e);
    bone(way < 0 ? 'lLower' : 'rLower', e, w);
    parts.push(join(`${name} upper arm`, s, e, h * 0.2, h * 0.15), join(`${name} forearm`, e, w, h * 0.15, h * 0.1), join(`${name} hand`, w, from(w, lower, h * 0.55), h * 0.12, h * 0.07));
  };
  const leg = (name: string, way: number, thigh: number, shin: number) => {
    const s = side(hips, way, h * 0.38), k = from(s, thigh, h * 1.85), f = from(k, shin, h * 1.7);
    bone(way < 0 ? 'lThigh' : 'rThigh', s, k);
    bone(way < 0 ? 'lShin' : 'rShin', k, f);
    parts.push(join(`${name} thigh`, s, k, h * 0.3, h * 0.2), join(`${name} shin`, k, f, h * 0.2, h * 0.1), join(`${name} foot`, f, from(f, way * 80, h * 0.55), h * 0.11, h * 0.09));
  };
  arm('Left', -1, p.lUpper, p.lLower);
  leg('Left', -1, p.lThigh, p.lShin);
  parts.push(join('Chest', from(hips, 180 - p.lean, h * 1.05), chest, h * 0.38, h * 0.62), join('Hips', hips, from(hips, 180 - p.lean, h * 0.75), h * 0.48, h * 0.34));
  leg('Right', 1, p.rThigh, p.rShin);
  const neckTop = from(chest, 180 - p.lean - p.neck, h * 0.75);
  parts.push(join('Neck', chest, neckTop, h * 0.17, h * 0.15), join('Head', from(neckTop, 180 - p.lean - p.neck, h * 0.05), from(neckTop, 180 - p.lean - p.neck, h * 0.55), h * 0.34, h * 0.44));
  arm('Right', 1, p.rUpper, p.rLower);
  bone('lean', hips, chest);
  bone('neck', chest, from(neckTop, 180 - p.lean - p.neck, h * 0.55));
  return { parts, bones };
}

/** A head construction: ball, centre line, brow, eye and nose lines and the jaw, seen from an angle. */
export function headObjects(yaw: number, pitch: number, at: Point, radius: number): Obj[] {
  const a = (yaw * Math.PI) / 180, b = (pitch * Math.PI) / 180;
  const turn = (x: number, y: number, z: number) => {
    const x1 = x * Math.cos(a) + z * Math.sin(a), z1 = -x * Math.sin(a) + z * Math.cos(a);
    return { x: at.x + x1 * radius, y: at.y - (y * Math.cos(b) - z1 * Math.sin(b)) * radius, z: y * Math.sin(b) + z1 * Math.cos(b) };
  };
  const line = (name: string, pts: [number, number, number][], closed = false): Obj | null => {
    // Only the part facing the viewer is drawn.
    const seen = pts.map((p) => turn(...p)).filter((p) => closed || p.z >= -0.05);
    if (seen.length < 2) return null;
    return createObj('vector', { name, fill: null, stroke: { color: '#2f6fed', width: 1.5, dash: 'solid' }, ...fromWorld([{ closed, nodes: seen.map((p) => ({ p: { x: p.x, y: p.y } })) }]) });
  };
  const level = (name: string, y: number, r: number) => line(name, Array.from({ length: 49 }, (_, i) => { const t = (i / 48) * Math.PI * 2 - Math.PI; return [Math.sin(t) * r, y, Math.cos(t) * r] as [number, number, number]; }));
  const outline = createObj('ellipse', { name: 'Skull', x: at.x - radius, y: at.y - radius, width: radius * 2, height: radius * 2, fill: null, stroke: { color: '#2f6fed', width: 1.5, dash: 'solid' } });
  const centre = line('Centre line', [...Array.from({ length: 25 }, (_, i) => { const t = Math.PI / 2 - (i / 24) * Math.PI; return [0, Math.sin(t), Math.cos(t)] as [number, number, number]; }), [0, -1.35, 0.72]]);
  const jaw = line('Jaw', [[-0.95, -0.05, 0.1], [-0.75, -0.85, 0.35], [-0.3, -1.3, 0.65], [0, -1.35, 0.72], [0.3, -1.3, 0.65], [0.75, -0.85, 0.35], [0.95, -0.05, 0.1]]);
  return [outline, centre, level('Brow line', 0.05, 1), level('Eye line', -0.22, 0.97), level('Nose line', -0.66, 0.75), jaw].filter((o): o is Obj => !!o);
}

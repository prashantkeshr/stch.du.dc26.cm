// References to draw from: a posable figure and a turnable head.
import { useState } from 'react';
import { POSES, figureObjects, headObjects, type Pose } from '../model/figure';
import { vectorPath } from '../model/vector';
import { Dialog } from '../ui/controls';
import { viewCenter } from './Canvas';
import { place } from './shapeActions';

const JOINTS: [keyof Pose, string][] = [['lean', 'Lean'], ['neck', 'Neck'], ['lUpper', 'Left arm'], ['lLower', 'Left forearm'], ['rUpper', 'Right arm'], ['rLower', 'Right forearm'], ['lThigh', 'Left thigh'], ['lShin', 'Left shin'], ['rThigh', 'Right thigh'], ['rShin', 'Right shin']];

export function FigureDialog({ onClose }: { onClose: () => void }) {
  const [what, setWhat] = useState<'figure' | 'head'>('figure');
  const [pose, setPose] = useState<Pose>(POSES.Standing);
  const [head, setHead] = useState({ yaw: 30, pitch: 0 });
  const make = (at: { x: number; y: number }, size: number) => (what === 'figure' ? figureObjects(pose, at, size) : headObjects(head.yaw, head.pitch, at, size / 4));
  const preview = make({ x: 0, y: 0 }, 200);
  const slider = (label: string, value: number, set: (v: number) => void, min = -180, max = 180) => (
    <label key={label} className="field"><span>{label}</span><input type="range" aria-label={label} min={min} max={max} value={value} onChange={(e) => set(Number(e.target.value))} /></label>
  );
  return (
    <Dialog title="Figure and head references" onClose={onClose} wide>
      <label className="field"><span>Reference</span><select aria-label="Reference kind" value={what} onChange={(e) => setWhat(e.target.value as 'figure' | 'head')}><option value="figure">Posable figure</option><option value="head">Head construction</option></select></label>
      <svg className="solid-preview" viewBox="-130 -150 260 300" role="img" aria-label="Preview of the reference">
        {preview.map((o) => (o.type === 'ellipse'
          ? <ellipse key={o.id} cx={o.x + o.width / 2} cy={o.y + o.height / 2} rx={o.width / 2} ry={o.height / 2} fill="none" stroke={o.stroke!.color} />
          : <path key={o.id} d={vectorPath(o)} fill={o.fill ?? 'none'} stroke={o.stroke!.color} />))}
      </svg>
      {what === 'figure' ? (
        <>
          <label className="field"><span>Pose</span><select aria-label="Pose" value="" onChange={(e) => setPose(POSES[e.target.value])}><option value="" disabled>Choose a pose</option>{Object.keys(POSES).map((n) => <option key={n}>{n}</option>)}</select></label>
          <div className="grid-2">{JOINTS.map(([k, n]) => slider(n, pose[k], (v) => setPose({ ...pose, [k]: v })))}</div>
        </>
      ) : <>{slider('Turn', head.yaw, (v) => setHead({ ...head, yaw: v }), -90, 90)}{slider('Tilt', head.pitch, (v) => setHead({ ...head, pitch: v }), -45, 45)}</>}
      <button type="button" className="btn primary block" onClick={() => { place(make(viewCenter(), 420), what === 'figure' ? 'Figure' : 'Head guide'); onClose(); }}>Add to board</button>
    </Dialog>
  );
}

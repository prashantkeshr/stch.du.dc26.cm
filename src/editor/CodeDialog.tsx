// Draw by writing: a small Python-like language, CSS drawings or a diagram language.
import { useState } from 'react';
import { cssToObjects } from '../model/cssArt';
import { diagramObjects } from '../model/diagramCode';
import { runTurtle } from '../model/turtle';
import { Dialog } from '../ui/controls';
import { viewCenter } from './Canvas';
import { place } from './shapeActions';

const KINDS = {
  python: {
    label: 'Python-style drawing', name: 'Code drawing', run: runTurtle,
    example: '# a flower\nwidth(2)\nfor i in range(18):\n    color(hsl(i * 20))\n    for side in range(4):\n        forward(90)\n        right(90)\n    right(20)\n',
    help: 'forward, back, right, left, goto, penup, pendown, color, width, begin_fill, end_fill, circle, rect, polygon, star, text. Loops, if, def, lists and maths work. It is a small language of its own, not full Python.',
  },
  css: {
    label: 'CSS drawing', name: 'CSS drawing', run: cssToObjects,
    example: '.face { width: 200px; height: 200px; border-radius: 50%; background: #ffd60a; }\n.face .eye { width: 26px; height: 36px; left: 55px; top: 55px; border-radius: 50%; background: black; }\n.face .other { width: 26px; height: 36px; right: 55px; top: 55px; border-radius: 50%; background: black; }\n.face .mouth { width: 100px; height: 20px; left: 50px; top: 135px; border-radius: 10px; background: #c0164a; }\n',
    help: 'Each rule with a width and height becomes a shape: left, top, right, bottom, background, gradients, border, border-radius, rotate and opacity.',
  },
  diagram: {
    label: 'Diagram language', name: 'Diagram', run: diagramObjects,
    example: 'graph TD\n  A[Idea] --> B{Worth doing?}\n  B -->|yes| C[Build it]\n  B -->|no| D(Park it)\n',
    help: 'Mermaid flowcharts and sequence diagrams, Graphviz digraph, and PlantUML sequence diagrams. The common parts of each.',
  },
} as const;
type Kind = keyof typeof KINDS;

export function CodeDialog({ onClose }: { onClose: () => void }) {
  const [kind, setKind] = useState<Kind>('python');
  const [code, setCode] = useState<Record<Kind, string>>({ python: KINDS.python.example, css: KINDS.css.example, diagram: KINDS.diagram.example });
  const [error, setError] = useState('');
  const draw = () => {
    try {
      const c = viewCenter();
      const at = kind === 'python' ? c : { x: c.x - 200, y: c.y - 150 };
      const made = KINDS[kind].run(code[kind], at);
      if (!made.length) return setError('The program ran but drew nothing.');
      place(made, KINDS[kind].name);
      onClose();
    } catch (e) { setError(e instanceof Error ? e.message : 'That could not be drawn.'); }
  };
  return (
    <Dialog title="Draw with code" onClose={onClose} wide>
      <label className="field"><span>Language</span>
        <select aria-label="Code language" value={kind} onChange={(e) => { setKind(e.target.value as Kind); setError(''); }}>
          {(Object.keys(KINDS) as Kind[]).map((k) => <option key={k} value={k}>{KINDS[k].label}</option>)}
        </select>
      </label>
      <textarea className="code" aria-label="Code" rows={12} spellCheck={false} value={code[kind]} onChange={(e) => setCode({ ...code, [kind]: e.target.value })} />
      <p className="hint">{KINDS[kind].help}</p>
      {error && <p className="hint" role="alert">{error}</p>}
      <button type="button" className="btn primary block" onClick={draw}>Draw it</button>
    </Dialog>
  );
}

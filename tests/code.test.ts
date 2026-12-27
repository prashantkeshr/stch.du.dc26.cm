import { describe, expect, it } from 'vitest';
import { runTurtle } from '../src/model/turtle';
import { cssToObjects } from '../src/model/cssArt';
import { diagramObjects } from '../src/model/diagramCode';

const at = { x: 0, y: 0 };
const run = (code: string) => runTurtle(code, at);

describe('Python-style drawing', () => {
  it('walks the turtle into one path', () => {
    const [p] = run('for i in range(4):\n    forward(100)\n    right(90)\n');
    expect(p.type).toBe('vector');
    expect([Math.round(p.width), Math.round(p.height), p.paths![0].nodes.length]).toEqual([100, 100, 5]);
  });
  it('has variables, functions, if, while, maths and shapes', () => {
    const made = run(`
# a row of dots
def dot_at(x, r=4):
    goto(x, 0)
    circle(r)

penup()
x = 0
while x < 30:
    if x % 20 == 0:
        color("red")
    elif x == 10:
        color("#00ff00")
    else:
        color("blue")
    dot_at(x)
    x += 10
`);
    expect(made.map((o) => [o.type, o.stroke?.color])).toEqual([['ellipse', '#e5484d'], ['ellipse', '#00ff00'], ['ellipse', '#e5484d']]);
  });
  it('fills an outline, writes text and draws other shapes', () => {
    const made = run('fillcolor("gold")\nbegin_fill()\nfor i in range(3):\n    fd(60)\n    lt(120)\nend_fill()\nrect(10, 20)\nstar(5, 30)\ntext("hi", 20)');
    expect(made.map((o) => o.type)).toEqual(['vector', 'rect', 'star', 'text']);
    expect(made[0].fill).toBe('#f5b700');
  });
  it('explains mistakes with the line, and stops runaway code', () => {
    expect(() => run('forward(10)\nfly(3)')).toThrow(/Line 2.*fly/);
    expect(() => run('while True:\n    x = 1')).toThrow(/too long/);
    expect(() => run('def f():\n    f()\nf()')).toThrow(/too deep/);
  });
  it('cannot reach anything outside itself', () => {
    for (const bad of ['constructor()', 'x = window', 'import os', '__proto__ = 1', 'x = "a".constructor'])
      expect(() => run(bad)).toThrow();
  });
});

describe('CSS art', () => {
  it('turns rules into shapes, children placed inside parents', () => {
    const made = cssToObjects(`.face { width: 100px; height: 100px; border-radius: 50%; background: #fd0; }
      .face .eye { width: 10px; height: 10px; left: 20px; top: 30px; background: black; transform: rotate(45deg); opacity: .5 }
      .box { width: 40px; height: 20px; left: 200px; background: linear-gradient(90deg, red, blue); border: 2px solid #000; border-radius: 4px }`, { x: 10, y: 10 });
    expect(made.map((o) => o.type)).toEqual(['ellipse', 'rect', 'rect']);
    expect([made[1].x, made[1].y, made[1].rotation, made[1].opacity]).toEqual([30, 40, 45, 0.5]);
    expect(made[2].gradient?.stops).toHaveLength(2);
    expect(made[2].stroke?.width).toBe(2);
  });
  it('says so when there is nothing to draw', () => expect(() => cssToObjects('hello', at)).toThrow());
});

describe('diagram languages', () => {
  const names = (src: string) => diagramObjects(src, at).filter((o) => o.text && !o.conn).map((o) => o.text!.content);
  const links = (src: string) => diagramObjects(src, at).filter((o) => o.conn);
  it('reads Mermaid flowcharts', () => {
    const src = 'graph TD\n  A[Start] --> B{Ready?}\n  B -->|yes| C(Go)\n  B -- no --> A';
    expect(names(src)).toEqual(['Start', 'Ready?', 'Go']);
    expect(links(src).map((o) => o.text?.content)).toEqual([undefined, 'yes', 'no']);
  });
  it('reads Graphviz DOT', () => {
    const src = 'digraph G {\n  a [label="Alpha"];\n  a -> b -> c [label="x"];\n}';
    expect(names(src)).toEqual(['Alpha', 'b', 'c']);
    expect(links(src)).toHaveLength(2);
  });
  it('reads Mermaid and PlantUML sequence diagrams, messages in order', () => {
    for (const src of ['sequenceDiagram\n  Ann->>Bob: hello\n  Bob-->>Ann: hi', '@startuml\nAnn -> Bob: hello\nBob --> Ann: hi\n@enduml']) {
      const made = diagramObjects(src, at);
      expect(made.filter((o) => o.type === 'rect').map((o) => o.text!.content)).toEqual(['Ann', 'Bob']);
      const arrows = made.filter((o) => o.type === 'arrow');
      expect(arrows.map((o) => o.text!.content)).toEqual(['hello', 'hi']);
      expect(arrows[1].y).toBeGreaterThan(arrows[0].y);
      expect(arrows[1].stroke!.dash).toBe('dashed');
    }
  });
});

// The diagram libraries: every item is a plain editable object.
import { createObj, textStyle } from './factory';
import type { Obj, ObjType, TextStyle } from './types';

export interface LibraryItem { id: string; name: string; type: ObjType; w: number; h: number; over?: Partial<Obj>; label?: string; text?: Partial<TextStyle> }
export interface LibraryGroup { title: string; items: LibraryItem[] }

const item = (id: string, name: string, w: number, h: number, label?: string, over: Partial<Obj> = {}, type: ObjType = 'rect'): LibraryItem =>
  ({ id, name, type, w, h, over, label });
const shape = (name: string, over: Partial<Obj> = {}) => ({ shape: name, ...over });
const paper = { fill: '#ffffff' };
const sharp = { sides: 4 };

export const LIBRARY: LibraryGroup[] = [
  {
    title: 'Callouts and drawing aids',
    items: [
      item('speech', 'Speech bubble', 180, 120, 'Say it', shape('speech', paper)),
      item('thought', 'Thought bubble', 180, 130, 'Hmm', shape('thought', paper)),
      item('callout', 'Callout', 180, 110, 'Note this', shape('callout', paper)),
      item('heart', 'Heart', 100, 90, undefined, shape('heart', { fill: '#fbdcdc' })),
      item('spiral', 'Spiral', 100, 100, undefined, shape('spiral', { fill: null })),
      item('lightning', 'Lightning', 70, 110, undefined, shape('lightning', { fill: '#ffd84d' })),
      item('ruler', 'Ruler (draw along its top)', 400, 44, undefined, shape('ruler', { fill: '#fdf0c2' })),
      item('protractor', 'Protractor', 260, 130, undefined, shape('protractor', paper)),
    ],
  },
  {
    title: 'Flowchart',
    items: [
      item('process', 'Process', 160, 64, 'Process', { radius: 6 }),
      item('terminator', 'Start or end', 160, 56, 'Start', { radius: 28 }),
      item('decision', 'Decision', 160, 100, 'Decision?', { ...sharp, fill: '#fdf0c2' }, 'polygon'),
      item('data', 'Input or output', 160, 64, 'Data', shape('parallelogram')),
      item('document', 'Document', 140, 90, 'Document', shape('document')),
      item('predefined', 'Subprocess', 160, 64, 'Subprocess', shape('predefined')),
      item('manual', 'Manual input', 140, 72, 'Input', shape('manual')),
      item('database', 'Database', 110, 100, 'Database', shape('cylinder')),
    ],
  },
  {
    title: 'UML',
    items: [
      item('class', 'Class', 200, 130, 'ClassName\n---\n+ field: Type\n---\n+ method(): void', shape('class', paper)),
      item('interface', 'Interface', 200, 100, '«interface»\nName\n---\n+ method(): void', shape('class', paper)),
      item('actor', 'Actor', 48, 90, 'Actor', shape('actor', paper)),
      item('usecase', 'Use case', 160, 72, 'Use case', paper, 'ellipse'),
      item('package', 'Package', 180, 110, 'Package', shape('package', paper)),
      item('component', 'Component', 170, 80, 'Component', shape('component', paper)),
      item('note', 'Note', 160, 80, 'Note', shape('note', { fill: '#fdf6d8' })),
      item('lifeline', 'Lifeline', 120, 320, 'Object', shape('lifeline', paper)),
    ],
  },
  {
    title: 'Entity relationship',
    items: [
      item('entity', 'Entity', 200, 120, 'Entity\n---\nid  PK\nname\ncreated_at', shape('class', paper)),
      item('weak', 'Weak entity', 160, 64, 'Weak entity', shape('predefined', paper)),
      item('relationship', 'Relationship', 150, 90, 'has', { ...sharp, ...paper }, 'polygon'),
      item('attribute', 'Attribute', 130, 56, 'attribute', paper, 'ellipse'),
    ],
  },
  {
    title: 'Network',
    items: [
      item('server', 'Server', 70, 84, 'Server', shape('server')),
      item('router', 'Router', 80, 80, 'Router', shape('router')),
      item('switch', 'Switch', 100, 60, 'Switch', shape('switch')),
      item('firewall', 'Firewall', 90, 70, 'Firewall', shape('firewall', { fill: '#fde0d8' })),
      item('cloud', 'Cloud', 180, 110, 'Internet', shape('cloud')),
      item('computer', 'Computer', 90, 74, 'Computer', shape('computer')),
      item('phone', 'Phone', 44, 80, 'Phone', shape('phone')),
      item('storage', 'Storage', 80, 90, undefined, shape('cylinder')),
    ],
  },
  {
    title: 'Business process (BPMN)',
    items: [
      item('bpmn-start', 'Start event', 48, 48, undefined, { fill: '#dcf5e6' }, 'ellipse'),
      item('bpmn-end', 'End event', 48, 48, undefined, shape('eventEnd', { fill: '#fde0d8' })),
      item('bpmn-task', 'Task', 140, 70, 'Task', { radius: 12, ...paper }),
      item('bpmn-xor', 'Exclusive gateway', 60, 60, undefined, shape('gatewayExclusive', { fill: '#fdf0c2' })),
      item('bpmn-and', 'Parallel gateway', 60, 60, undefined, shape('gatewayParallel', { fill: '#fdf0c2' })),
      item('bpmn-pool', 'Pool or lane', 480, 140, undefined, shape('pool', paper)),
    ],
  },
  {
    title: 'Cloud and infrastructure',
    items: [
      item('queue', 'Queue', 150, 60, 'Queue', shape('queue')),
      item('bucket', 'Object store', 70, 76, 'Files', shape('bucket')),
      item('container', 'Container', 140, 80, 'Container', shape('container')),
      item('service', 'Service', 70, 70, 'Service', shape('gear')),
      item('region', 'Region', 360, 240, undefined, { fill: '#ffffff', radius: 14, stroke: { color: '#8a8f9e', width: 1.5, dash: 'dashed' } }),
    ],
  },
  {
    title: 'Floor plan',
    items: [
      item('wall', 'Wall', 240, 14, undefined, { fill: '#3a3d46', stroke: null }),
      item('room', 'Room', 240, 180, undefined, { ...paper, stroke: { color: '#3a3d46', width: 6, dash: 'solid' } }),
      item('door', 'Door', 60, 60, undefined, shape('door', paper)),
      item('window', 'Window', 100, 14, undefined, shape('window', paper)),
      item('stairs', 'Stairs', 160, 70, undefined, shape('stairs', paper)),
      item('bed', 'Bed', 110, 140, undefined, shape('bed', paper)),
      item('sofa', 'Sofa', 150, 66, undefined, shape('sofa', paper)),
      item('table-chairs', 'Table and chairs', 110, 110, undefined, shape('chairs', paper)),
      item('bath', 'Bath', 140, 70, undefined, shape('bath', paper)),
    ],
  },
  {
    title: 'Mind map and organisation',
    items: [
      item('topic', 'Topic', 150, 44, 'Topic', { radius: 22, fill: '#eef1fd', meta: { mind: true } }),
      item('person', 'Person', 180, 70, 'Name\nRole', { radius: 8, ...paper }),
      item('milestone', 'Milestone', 28, 28, undefined, { ...sharp, fill: '#2f4fe0' }, 'polygon'),
    ],
  },
];

export const libraryItem = (id: string) => LIBRARY.flatMap((g) => g.items).find((i) => i.id === id)!;
/** Drag-and-drop data type for a library item's id. */
export const ITEM_TYPE = 'application/x-dsketch-item';

export function libraryObject(i: LibraryItem, x: number, y: number, label = i.label): Obj {
  return createObj(i.type, {
    name: i.name, x, y, width: i.w, height: i.h, ...i.over,
    ...(label ? { text: textStyle({ content: label, size: 14, align: 'center' }) } : {}),
  });
}

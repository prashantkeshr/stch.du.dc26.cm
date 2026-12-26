// Diagram templates, built from the same library objects and connectors a user would place by hand.
import { reroute } from '../model/connect';
import { createDoc, createObj, textStyle } from '../model/factory';
import { layered } from '../model/layout';
import { libraryItem, libraryObject } from '../model/library';
import { layoutMind, mindLink, mindTopic } from '../model/mind';
import type { Conn, Doc, Obj, Page } from '../model/types';
import { addObj } from '../store/commands';
import type { Template } from './templates';

const make = (id: string, x: number, y: number, label?: string, over: Partial<Obj> = {}) =>
  ({ ...libraryObject(libraryItem(id), x, y, label ?? libraryItem(id).label), ...over });

function join(a: Obj, b: Obj, conn: Partial<Conn> = {}, label?: string, over: Partial<Obj> = {}): Obj {
  const end = (o: Obj) => ({ id: o.id, side: 'auto' as const, x: 0, y: 0 });
  return createObj('connector', {
    conn: { a: end(a), b: end(b), route: 'elbow', startHead: 'none', endHead: 'arrow', ...conn },
    ...(label ? { text: textStyle({ content: label, size: 12, align: 'center' }) } : {}),
    ...over,
  });
}

function build(name: string, objects: Obj[], arrange: (p: Page) => Page = (p) => p): Doc {
  const doc = createDoc(name);
  const page = objects.reduce((p, o) => addObj(p, o), doc.pages[0]);
  return { ...doc, pages: [reroute(arrange(page))] };
}

const template = (id: string, title: string, doc: () => Doc): Template => ({ id, title, category: 'Diagram', make: doc });

export const DIAGRAMS: Template[] = [
  template('flow', 'Decision flow', () => {
    const start = make('terminator', 0, 0, 'Request arrives');
    const valid = make('decision', 0, 130, 'Is it valid?');
    const reply = make('process', 280, 148, 'Reply with reason');
    const work = make('process', 0, 310, 'Process it');
    const done = make('terminator', 0, 440, 'Done');
    return build('Decision flow', [start, valid, reply, work, done,
      join(start, valid), join(valid, reply, {}, 'No'), join(valid, work, {}, 'Yes'), join(work, done)]);
  }),
  template('uml', 'UML class diagram', () => {
    const shape = make('interface', 190, 0, '«interface»\nShape\n---\n+ area(): number');
    const rect = make('class', 60, 220, 'Rectangle\n---\n- width: number\n- height: number\n---\n+ area(): number');
    const circle = make('class', 340, 220, 'Circle\n---\n- radius: number\n---\n+ area(): number');
    const canvas = make('class', 660, 0, 'Canvas\n---\n- shapes: Shape[]\n---\n+ add(shape): void');
    const dashed = { stroke: { color: '#1c1d21', width: 2, dash: 'dashed' as const } };
    return build('UML class diagram', [shape, rect, circle, canvas,
      join(rect, shape, { endHead: 'triangle' }, undefined, dashed), join(circle, shape, { endHead: 'triangle' }, undefined, dashed),
      join(canvas, shape, { startHead: 'diamond', endHead: 'arrow' }, 'holds')]);
  }),
  template('er', 'Entity relationship', () => {
    const customer = make('entity', 0, 0, 'Customer\n---\nid  PK\nname\nemail');
    const order = make('entity', 320, 0, 'Order\n---\nid  PK\ncustomer_id  FK\nplaced_at');
    const line = make('entity', 640, 0, 'Order line\n---\nid  PK\norder_id  FK\nquantity');
    return build('Entity relationship', [customer, order, line,
      join(customer, order, { startHead: 'one', endHead: 'many' }, 'places'), join(order, line, { startHead: 'one', endHead: 'many' }, 'contains')]);
  }),
  template('state', 'State diagram', () => {
    const dot = createObj('ellipse', { name: 'Start', x: 40, y: 0, width: 24, height: 24, fill: '#1c1d21', stroke: null });
    const idle = make('process', 0, 90, 'Idle', { radius: 18 });
    const busy = make('process', 260, 90, 'Working', { radius: 18 });
    const done = make('process', 520, 90, 'Finished', { radius: 18 });
    const failed = make('process', 260, 270, 'Failed', { radius: 18 });
    return build('State diagram', [dot, idle, busy, done, failed,
      join(dot, idle), join(idle, busy, {}, 'start'), join(busy, done, {}, 'success'), join(busy, failed, {}, 'error'), join(failed, idle, {}, 'retry')]);
  }),
  template('concept', 'Concept map', () => {
    const node = (x: number, y: number, label: string) => make('process', x, y, label, { radius: 24 });
    const centre = node(260, 160, 'Learning'), a = node(0, 0, 'Practice'), b = node(520, 0, 'Feedback'), c = node(0, 320, 'Memory'), d = node(520, 320, 'Motivation');
    const curved = { route: 'curved' as const };
    return build('Concept map', [centre, a, b, c, d,
      join(a, centre, curved, 'builds'), join(b, centre, curved, 'corrects'), join(centre, c, curved, 'fills'), join(d, centre, curved, 'drives')]);
  }),
  template('swimlanes', 'Swimlanes', () => {
    const lanes = ['Customer', 'Sales', 'Warehouse'].flatMap((name, i) => [
      createObj('rect', { name: `${name} lane`, x: 0, y: i * 150, width: 900, height: 150, fill: i % 2 ? '#f1f2f8' : '#ffffff', stroke: { color: '#9aa0b4', width: 1, dash: 'solid' } }),
      createObj('rect', { name, x: 0, y: i * 150, width: 110, height: 150, fill: '#dfe4fb', stroke: { color: '#9aa0b4', width: 1, dash: 'solid' }, text: textStyle({ content: name, size: 14, weight: 700, align: 'center' }) }),
    ]);
    const order = make('process', 170, 45, 'Place order');
    const check = make('process', 390, 195, 'Check stock');
    const ship = make('process', 610, 345, 'Ship');
    return build('Swimlanes', [...lanes, order, check, ship, join(order, check), join(check, ship)]);
  }),
  template('network', 'Network', () => {
    const cloud = make('cloud', 200, 0), firewall = make('firewall', 245, 170), router = make('router', 250, 310);
    const sw = make('switch', 240, 460), server = make('server', 60, 600), pc = make('computer', 250, 610), phone = make('phone', 460, 605);
    const wire = { endHead: 'none' as const };
    return build('Network', [cloud, firewall, router, sw, server, pc, phone,
      join(cloud, firewall, wire), join(firewall, router, wire), join(router, sw, wire), join(sw, server, wire), join(sw, pc, wire), join(sw, phone, wire)]);
  }),
  template('org', 'Organisation chart', () => {
    const who = (label: string) => make('person', 0, 0, label);
    const lead = who('Asha Rao\nDirector'), eng = who('Ben Okafor\nEngineering'), des = who('Mina Sato\nDesign'), ops = who('Luis Ortiz\nOperations');
    const a = who('Dev Patel\nPlatform'), b = who('Sara Lind\nApps');
    const people = [lead, eng, des, ops, a, b];
    const down = { endHead: 'none' as const };
    return build('Organisation chart', [...people, join(lead, eng, down), join(lead, des, down), join(lead, ops, down), join(eng, a, down), join(eng, b, down)],
      (p) => layered(p, people.map((o) => o.id), 'down'));
  }),
  template('mind', 'Mind map', () => {
    const root = mindTopic(0, 0, 'Product launch', { width: 180, height: 56, radius: 28, fill: '#dfe4fb' });
    const objects: Obj[] = [root];
    for (const [branch, leaves] of [['Audience', ['Students', 'Teams']], ['Channels', ['Web', 'Events']], ['Timeline', ['Beta', 'Release']], ['Budget', []]] as const) {
      const b = mindTopic(0, 0, branch);
      objects.push(b, mindLink(root.id, b.id));
      for (const leaf of leaves) {
        const l = mindTopic(0, 0, leaf, { fill: '#ffffff' });
        objects.push(l, mindLink(b.id, l.id));
      }
    }
    return build('Mind map', objects, (p) => layoutMind(p, root.id));
  }),
  template('timeline', 'Timeline', () => {
    const steps = [['Research', 'January'], ['Prototype', 'March'], ['Beta', 'June'], ['Launch', 'September']];
    const marks = steps.map((_, i) => make('milestone', i * 220, 0));
    const labels = steps.flatMap(([title, when], i) => [
      createObj('text', { x: i * 220 - 66, y: 44, width: 160, height: 22, text: textStyle({ content: title, size: 17, weight: 600, align: 'center' }) }),
      createObj('text', { x: i * 220 - 66, y: -36, width: 160, height: 19, fill: '#5b5f70', text: textStyle({ content: when, size: 14, align: 'center' }) }),
    ]);
    return build('Timeline', [...marks, ...labels, ...marks.slice(1).map((m, i) => join(marks[i], m, { route: 'straight', endHead: 'none' }))]);
  }),
  template('sequence', 'Sequence diagram', () => {
    const names = ['Browser', 'Server', 'Database'];
    const lines = names.map((n, i) => make('lifeline', i * 240, 0, n));
    const message = (from: number, to: number, y: number, text: string, reply = false) => {
      const at = (i: number) => ({ x: i * 240 + 60, y });
      return createObj('connector', {
        conn: { a: at(from), b: at(to), route: 'straight', startHead: 'none', endHead: reply ? 'arrow' : 'triangle-filled' },
        stroke: { color: '#1c1d21', width: 1.5, dash: reply ? 'dashed' : 'solid' }, text: textStyle({ content: text, size: 12, align: 'center' }),
      });
    };
    return build('Sequence diagram', [...lines, message(0, 1, 90, 'request page'), message(1, 2, 140, 'query'), message(2, 1, 200, 'rows', true), message(1, 0, 260, 'HTML', true)]);
  }),
];

import { describe, expect, it } from 'vitest';
import { comicPanels, screenTone, speedLines } from '../src/model/comics';
import { LESSONS, lessonSheet } from '../src/model/lessons';
import { productMockup } from '../src/model/mockups';

const box = { x: 0, y: 0, width: 600, height: 800 };

describe('comics, mock-ups and lessons', () => {
  it('lays panels inside the page without overlapping', () => {
    for (const layout of ['four', 'rows', 'action', 'six']) {
      const p = comicPanels(layout, box);
      for (const a of p) {
        expect(a.x + a.width).toBeLessThanOrEqual(600);
        expect(a.y + a.height).toBeLessThanOrEqual(800);
        for (const b of p) if (a !== b) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
      }
    }
  });
  it('makes speed lines and screen tone as one shape each, kept to a sensible size', () => {
    expect(speedLines('focus', box).paths!.length).toBeGreaterThan(30);
    expect(speedLines('side', box).paths!.length).toBeGreaterThan(10);
    const tone = screenTone(box, 4, true);
    expect(tone.paths!.length).toBeLessThanOrEqual(3000);
    expect(tone.width).toBeLessThanOrEqual(600);
  });
  it('gives every product mock-up a print area inside it', () => {
    for (const kind of ['tshirt', 'mug', 'poster', 'card'] as const) {
      const { objects, area } = productMockup(kind, 100, 100);
      expect(objects.length).toBeGreaterThan(0);
      expect(area.width).toBeGreaterThan(50);
      expect(area.x).toBeGreaterThanOrEqual(100);
    }
  });
  it('builds each lesson up step by step', () => {
    for (const [name, lesson] of Object.entries(LESSONS)) {
      const sheet = lessonSheet(name, 0, 0);
      expect(sheet.filter((o) => o.type === 'text').length, name).toBe(lesson.length);
      expect(sheet.filter((o) => o.name === 'New lines').length, name).toBe(lesson.length);
    }
  });
});

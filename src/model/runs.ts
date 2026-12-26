// Styling part of a text: ranges of characters that differ from the box's own style.
import type { Run, RunStyle } from './types';

const KEYS = ['weight', 'italic', 'underline', 'color', 'font', 'bg', 'link', 'script', 'scale'] as const;
const same = (a: RunStyle, b: RunStyle) => KEYS.every((k) => a[k] === b[k]);
const styled = (r: RunStyle) => KEYS.some((k) => r[k] !== undefined && r[k] !== false);

/** One entry per character, then merged back into ranges. */
function spread(runs: Run[] | undefined, length: number): RunStyle[] {
  const chars: RunStyle[] = Array.from({ length }, () => ({}));
  for (const { from, to, ...style } of runs ?? [])
    for (let i = Math.max(0, from); i < Math.min(length, to); i++) chars[i] = { ...chars[i], ...style };
  return chars;
}

function gather(chars: RunStyle[]): Run[] | undefined {
  const out: Run[] = [];
  chars.forEach((style, i) => {
    if (!styled(style)) return;
    const last = out[out.length - 1];
    if (last && last.to === i && same(last, style)) last.to = i + 1;
    else out.push({ from: i, to: i + 1, ...style });
  });
  return out.length ? out : undefined;
}

/** Applies a change to characters [from, to). A value of undefined removes that property. */
export function styleRange(runs: Run[] | undefined, from: number, to: number, change: RunStyle, length: number): Run[] | undefined {
  const chars = spread(runs, length);
  for (let i = from; i < Math.min(to, length); i++) {
    const next = { ...chars[i], ...change };
    for (const k of KEYS) if (next[k] === undefined) delete next[k];
    chars[i] = next;
  }
  return gather(chars);
}

/** Keeps styles attached to their words after the text has been edited. */
export function shiftRuns(runs: Run[] | undefined, before: string, after: string): Run[] | undefined {
  if (!runs || before === after) return runs;
  let head = 0;
  while (head < before.length && head < after.length && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  const old = spread(runs, before.length);
  // Newly typed characters take the style of the one before them, if that one was styled right up to the edit.
  const inside = head > 0 && head < before.length - tail ? old[head - 1] : {};
  return gather([
    ...old.slice(0, head),
    ...Array.from({ length: after.length - head - tail }, () => inside),
    ...old.slice(before.length - tail),
  ]);
}

/** A line of text cut where its styling changes. `from` is the line's position in the whole text. */
export function segments(line: string, from: number, runs: Run[] | undefined): ({ text: string } & RunStyle)[] {
  if (!runs?.length) return [{ text: line }];
  const cuts = [...new Set([0, line.length, ...runs.flatMap((r) => [r.from - from, r.to - from]).filter((v) => v > 0 && v < line.length)])].sort((a, b) => a - b);
  return cuts.slice(1).map((end, i) => {
    const start = cuts[i];
    const hit = runs.find((r) => r.from <= from + start && r.to > from + start);
    const { from: _f, to: _t, ...style } = hit ?? { from: 0, to: 0 };
    return { text: line.slice(start, end), ...style };
  });
}

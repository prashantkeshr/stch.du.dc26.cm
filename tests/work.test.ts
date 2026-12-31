import { describe, expect, it } from 'vitest';
import { NEUTRAL } from '../src/model/develop';
import { latestOnly, run } from '../src/work/run';

describe('background work', () => {
  it('gives the same result where there is no worker', async () => {
    const data = new Uint8ClampedArray([100, 100, 100, 255]);
    const out = await run('develop', data, 1, 1, { ...NEUTRAL, exposure: 1 });
    expect(out[0]).toBeGreaterThan(150);
    const mask = new Uint8Array([0, 1]);
    const filled = await run('inpaint', { data: new Uint8ClampedArray([9, 8, 7, 255, 0, 0, 0, 255]), width: 2, height: 1 }, mask);
    expect([...filled.slice(4, 7)]).toEqual([9, 8, 7]);
  });
  it('skips the jobs a newer one has replaced', async () => {
    const next = latestOnly(), done: number[] = [];
    const job = (n: number) => () => new Promise<void>((r) => setTimeout(() => { done.push(n); r(); }, 5));
    next(job(1)); next(job(2)); next(job(3));
    await new Promise((r) => setTimeout(r, 40));
    expect(done).toEqual([1, 3]);
  });
});

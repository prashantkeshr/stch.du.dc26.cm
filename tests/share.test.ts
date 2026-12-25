import { describe, expect, it } from 'vitest';
import { needsPassword, packShare, unpackShare } from '../src/export/share';

const json = JSON.stringify({ app: 'dhurta-sketch', doc: { name: 'Café ☕', pages: Array.from({ length: 200 }, (_, i) => ({ i, note: 'repeat me' })) } });

describe('sharing a board in a link', () => {
  it('compresses into link-safe characters and comes back exactly', async () => {
    const code = await packShare(json);
    expect(code).toMatch(/^p\.[A-Za-z0-9_-]+$/);
    expect(code.length).toBeLessThan(json.length / 3);
    expect(needsPassword(code)).toBe(false);
    expect(await unpackShare(code)).toBe(json);
  });

  it('can be locked with a password, which is then required', async () => {
    const code = await packShare(json, 'open sesame');
    expect(needsPassword(code)).toBe(true);
    expect(await unpackShare(code, 'open sesame')).toBe(json);
    await expect(unpackShare(code, 'wrong')).rejects.toThrow(/password/i);
  });

  it('refuses damaged links and ones that would expand without limit', async () => {
    await expect(unpackShare('p.not-really')).rejects.toThrow(/link/i);
    await expect(unpackShare('zzz')).rejects.toThrow(/link/i);
    const bomb = await packShare('0'.repeat(3_000_000));
    await expect(unpackShare(bomb, '', 1_000_000)).rejects.toThrow(/too large/i);
  });
});

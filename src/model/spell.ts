// Spelling against a Hunspell word list: the words are built from its stems and endings, once, when asked for.

export interface Words { known: Set<string>; /** words never to be offered as a correction */ quiet: Set<string> }
interface Rule { prefix: boolean; cross: boolean; strip: string; add: string; when: RegExp | null }

function rules(aff: string) {
  const byFlag = new Map<string, Rule[]>(), cross = new Map<string, boolean>();
  let quiet = '', compoundOnly = '';
  for (const line of aff.split(/\r?\n/)) {
    const [kind, flag, a, b, c] = line.trim().split(/\s+/);
    if (kind === 'NOSUGGEST') quiet = flag;
    else if (kind === 'ONLYINCOMPOUND') compoundOnly = flag;
    else if (kind !== 'SFX' && kind !== 'PFX') continue;
    else if (c === undefined) cross.set(kind + flag, a === 'Y');
    else {
      const prefix = kind === 'PFX';
      const list = byFlag.get(flag) ?? byFlag.set(flag, []).get(flag)!;
      list.push({ prefix, cross: cross.get(kind + flag) ?? false, strip: a === '0' ? '' : a, add: b === '0' ? '' : b.split('/')[0], when: c === '.' ? null : new RegExp(prefix ? `^${c}` : `${c}$`) });
    }
  }
  return { byFlag, quiet, compoundOnly };
}

const apply = (word: string, r: Rule) => {
  if (r.when && !r.when.test(word)) return null;
  if (r.prefix) return word.startsWith(r.strip) ? r.add + word.slice(r.strip.length) : null;
  return word.endsWith(r.strip) ? word.slice(0, word.length - r.strip.length) + r.add : null;
};

export function expandDictionary(aff: string, dic: string): Words {
  const { byFlag, quiet: quietFlag, compoundOnly } = rules(aff);
  const known = new Set<string>(), quiet = new Set<string>();
  for (const line of dic.split(/\r?\n/).slice(1)) {
    const [stem, flags = ''] = line.trim().split('/');
    if (!stem || (compoundOnly && flags.includes(compoundOnly))) continue;
    const hush = !!quietFlag && flags.includes(quietFlag);
    const add = (w: string) => { known.add(w); if (hush) quiet.add(w); };
    add(stem);
    const mine = [...flags].flatMap((f) => byFlag.get(f) ?? []);
    const ended: string[] = [];
    for (const r of mine) {
      if (r.prefix) continue;
      const made = apply(stem, r);
      if (made !== null) { add(made); if (r.cross) ended.push(made); }
    }
    for (const r of mine) {
      if (!r.prefix) continue;
      for (const base of r.cross ? [stem, ...ended] : [stem]) { const made = apply(base, r); if (made !== null) add(made); }
    }
  }
  return { known, quiet };
}

const plain = (w: string) => w.replace(/’/g, "'");
const capital = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

function right(word: string, { known }: Words): boolean {
  const w = plain(word);
  if (known.has(w)) return true;
  // A capital at the start of a sentence, or a whole word in capitals.
  if (w !== w.toLowerCase() && (known.has(w.toLowerCase()) || known.has(capital(w.toLowerCase())) && w === w.toUpperCase())) return true;
  const owner = /^(.*?)('s|')$/.exec(w);
  return !!owner && right(owner[1], { known, quiet: new Set() });
}

/** The words not in the list, with the place each starts. Links, addresses, initials and anything with a digit are passed over. */
export function misspelt(text: string, words: Words): { word: string; at: number }[] {
  const out: { word: string; at: number }[] = [];
  for (const chunk of text.matchAll(/\S+/g)) {
    if (/\d|@|:\/\/|www\.|\.[a-z]{2,}/i.test(chunk[0])) continue;
    for (const m of chunk[0].matchAll(/[A-Za-z]+(?:['’][A-Za-z]+)*['’]?/g)) {
      const word = m[0].replace(/['’]$/, '');
      if (word.length < 2 || (word === word.toUpperCase() && word.length < 5) || right(word, words)) continue;
      out.push({ word, at: chunk.index + m.index });
    }
  }
  return out;
}

const LETTERS = "abcdefghijklmnopqrstuvwxyz'";
function edits(w: string): string[] {
  const out: string[] = [];
  // swapped neighbours first, all along the word: the commonest slip
  for (let i = 0; i + 1 < w.length; i++) out.push(w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2));
  for (let i = 0; i <= w.length; i++) {
    const head = w.slice(0, i), tail = w.slice(i);
    for (const c of LETTERS) { if (tail) out.push(head + c + tail.slice(1)); out.push(head + c + tail); }
    if (tail) out.push(head + tail.slice(1));
  }
  return out;
}

/** Up to `most` known words one slip away, or two if none are, written with the same capitals. */
export function suggest(word: string, words: Words, most = 5): string[] {
  const w = plain(word), low = w.toLowerCase();
  const found = new Set<string>();
  const offer = (c: string) => {
    for (const form of [c, capital(c)]) if (words.known.has(form) && !words.quiet.has(form)) { found.add(form); return; }
  };
  offer(low);
  const first = edits(low);
  first.forEach(offer);
  if (!found.size && w.length < 16) for (const e of first) { for (const again of edits(e)) offer(again); if (found.size > 40) break; }
  // The same first letter and a like length are the likelier meaning; otherwise the order found stands.
  const score = (c: string) => (c[0].toLowerCase() === low[0] ? 0 : 2) + (c.length === low.length ? 0 : 1);
  const upper = w.length > 1 && w === w.toUpperCase(), titled = w[0] === w[0].toUpperCase();
  return [...new Set([...found].sort((a, b) => score(a) - score(b)).map((c) => (upper ? c.toUpperCase() : titled ? capital(c) : c)))].filter((c) => c !== word).slice(0, most);
}

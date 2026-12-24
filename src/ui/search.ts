// Ranking for the command search box.
export interface Searchable { title: string; group: string; keywords?: string }

/** 0 means no match; higher is better. */
function score(word: string, title: string, rest: string): number {
  if (title.startsWith(word)) return 100;
  if (title.split(' ').some((w) => w.startsWith(word))) return 80;
  if (rest.split(' ').some((w) => w.startsWith(word))) return 50;
  if (title.includes(word)) return 30;
  // Skipped letters ("rctngl"): all in order, starting on the title's first letter.
  if (word.length > 2 && title[0] === word[0]) {
    let i = 0;
    for (const ch of title) if (ch === word[i]) i++;
    if (i === word.length) return 10;
  }
  return 0;
}

export function searchCommands<T extends Searchable>(list: T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list
    .map((item, order) => {
      const title = item.title.toLowerCase(), rest = `${item.group} ${item.keywords ?? ''}`.toLowerCase();
      const scores = words.map((w) => score(w, title, rest));
      return { item, order, total: scores.every(Boolean) ? scores.reduce((a, b) => a + b, 0) : 0 };
    })
    .filter((r) => r.total)
    .sort((a, b) => b.total - a.total || a.order - b.order)
    .map((r) => r.item);
}

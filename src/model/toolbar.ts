// The order of tools on the toolbar, in groups, as arranged by the person using it.
type Groups = string[][];

export function arrange(defaults: Groups, saved?: Groups): Groups {
  if (!saved) return defaults;
  const unplaced = new Set(defaults.flat());
  const groups = defaults.map((_, i) => (saved[i] ?? []).filter((id) => unplaced.delete(id)));
  // A tool added to the app since the order was saved joins its usual group.
  defaults.forEach((group, i) => groups[i].push(...group.filter((id) => unplaced.has(id))));
  return groups;
}

/** Puts a tool where another one is; it lands after it when moving down, before it when moving up. */
export function moveOnto(groups: Groups, id: string, onto: string): Groups {
  const flat = groups.flat();
  if (id === onto || !flat.includes(id) || !flat.includes(onto)) return groups;
  const after = flat.indexOf(id) < flat.indexOf(onto) ? 1 : 0;
  return groups.map((group) => {
    const rest = group.filter((x) => x !== id);
    const at = rest.indexOf(onto);
    if (at >= 0) rest.splice(at + after, 0, id);
    return rest;
  });
}

/** One place up or down; at the edge of a group it passes into the next. */
export function step(groups: Groups, id: string, by: -1 | 1): Groups {
  const g = groups.findIndex((group) => group.includes(id));
  if (g < 0) return groups;
  const next = groups.map((group) => [...group]);
  const i = next[g].indexOf(id), j = i + by;
  if (j >= 0 && j < next[g].length) [next[g][i], next[g][j]] = [next[g][j], next[g][i]];
  else if (next[g + by]) {
    next[g].splice(i, 1);
    if (by < 0) next[g + by].push(id); else next[g + by].unshift(id);
  }
  return next;
}

/** Columns that keep every tool in view on a screen this tall: two if it can, four at most. */
export function columnsFor(sizes: number[], height: number): 2 | 3 | 4 {
  const tall = (c: number) => sizes.reduce((sum, n) => sum + (n ? Math.ceil(n / c) * 32 + 11 : 0), 64);
  return tall(2) <= height ? 2 : tall(3) <= height ? 3 : 4;
}

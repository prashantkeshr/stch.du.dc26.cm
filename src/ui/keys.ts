// Single-letter tool shortcuts the user can change.
export type Keys = Record<string, string>;

export function assignKey(keys: Keys, tool: string, key: string): Keys {
  if (!/^[a-z0-9]$/i.test(key)) return keys;
  const next = key.toUpperCase();
  const holder = Object.keys(keys).find((t) => t !== tool && keys[t] === next);
  return { ...keys, ...(holder ? { [holder]: keys[tool] } : {}), [tool]: next };
}

const STORE = 'dsketch:keys';
export function loadKeys(defaults: Keys): Keys {
  let keys = { ...defaults };
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Record<string, unknown>;
    for (const [tool, key] of Object.entries(saved)) if (tool in defaults && typeof key === 'string') keys = assignKey(keys, tool, key);
  } catch { /* unreadable settings fall back to the defaults */ }
  return keys;
}
export const saveKeys = (keys: Keys) => localStorage.setItem(STORE, JSON.stringify(keys));
export const resetKeys = () => localStorage.removeItem(STORE);

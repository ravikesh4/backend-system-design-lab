import type { BarItem, Cell, KvEntry, ListItem, Panel, Tone } from './types';

export const stats = (
  title: string,
  o: Record<string, string | number>,
  tones: Record<string, Tone | undefined> = {},
  note?: string,
): Panel => ({
  kind: 'stats',
  title,
  note,
  items: Object.entries(o).map(([label, value]) => ({ label, value, tone: tones[label] })),
});

export const kv = (title: string, entries: KvEntry[], note?: string, wide?: boolean): Panel => ({
  kind: 'kv',
  title,
  entries,
  note,
  wide,
});

export const list = (title: string, items: Array<ListItem | string>, note?: string, wide?: boolean): Panel => ({
  kind: 'list',
  title,
  note,
  wide,
  items: items.map((i) => (typeof i === 'string' ? { text: i } : i)),
});

export const table = (title: string, columns: string[], rows: Cell[][], keys?: string[], note?: string, wide?: boolean): Panel => ({
  kind: 'table',
  title,
  columns,
  rows,
  keys,
  note,
  wide,
});

/** Table from an array of objects; the key field identifies rows for change highlighting. */
export const objTable = (title: string, objs: Record<string, Cell>[], keyField?: string, note?: string, wide?: boolean): Panel => {
  const columns = [...new Set(objs.flatMap((o) => Object.keys(o)))];
  const k = keyField ?? columns[0];
  return {
    kind: 'table',
    title,
    columns,
    rows: objs.map((o) => columns.map((c) => o[c])),
    keys: objs.map((o) => `${title}:${String(o[k])}`),
    note,
    wide,
  };
};

export const code = (title: string, text: string, note?: string, wide?: boolean): Panel => ({ kind: 'code', title, text, note, wide });

export const bars = (title: string, items: BarItem[], note?: string, wide = true): Panel => ({ kind: 'bars', title, items, note, wide });

/** Progress lives in localStorage. These helpers read what each feature already saves. */
const LABS_KEY = 'bl-labs-tried';
const SEEN_KEY = 'bl-seen';

const read = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

/** Called when a lab action runs. */
export function markLabTried(id: string) {
  if (id.startsWith('cloud-')) return;
  const all = read<Record<string, number>>(LABS_KEY, {});
  if (all[id]) return;
  all[id] = Date.now();
  localStorage.setItem(LABS_KEY, JSON.stringify(all));
}
/** Called when a page worth counting is opened (low-level designs). */
export function markSeen(key: string) {
  const all = read<Record<string, number>>(SEEN_KEY, {});
  if (all[key]) return;
  all[key] = Date.now();
  localStorage.setItem(SEEN_KEY, JSON.stringify(all));
}

export interface Progress {
  labs: Set<string>;
  questions: Set<string>;
  exercises: Set<string>;
  incidents: Set<string>;
  reviews: Set<string>;
  designs: Set<string>;
  cards: { reviewed: number; learned: number };
}
export function loadProgress(): Progress {
  const labs = new Set(Object.keys(read<Record<string, number>>(LABS_KEY, {})));
  const questions = new Set<string>();
  const reviews = new Set<string>();
  for (let k = 0; k < localStorage.length; k++) {
    const key = localStorage.key(k) ?? '';
    const practice = /^iv-(?:practice|rubric)-(.+)$/.exec(key);
    if (practice) {
      const v = read<Record<string, unknown>>(key, {});
      if (Object.values(v).some((x) => (typeof x === 'string' ? x.trim().length > 0 : !!x))) questions.add(practice[1]);
    }
    const review = /^api-review-(.+)$/.exec(key);
    if (review && read<{ revealed?: boolean }>(key, {}).revealed) reviews.add(review[1]);
  }
  const solved = (key: string) => new Set(Object.entries(read<Record<string, { solved?: boolean }>>(key, {})).filter(([, v]) => v?.solved).map(([k]) => k));
  const seen = read<Record<string, number>>(SEEN_KEY, {});
  const cards = read<Record<string, { box: number }>>('iv-cards', {});
  return {
    labs,
    questions,
    exercises: solved('ex-solved'),
    incidents: solved('iv-incidents'),
    reviews,
    designs: new Set(Object.keys(seen).filter((k) => k.startsWith('lld:')).map((k) => k.slice(4))),
    cards: { reviewed: Object.keys(cards).length, learned: Object.values(cards).filter((c) => c.box >= 3).length },
  };
}

/** Every key this app writes, for export, import and reset. */
const OWN = /^(bl-|iv-|ex-|api-review-|algo-|backend-lab\.)/;
export function exportProgress(): string {
  const out: Record<string, string> = {};
  for (let k = 0; k < localStorage.length; k++) {
    const key = localStorage.key(k) ?? '';
    if (OWN.test(key)) out[key] = localStorage.getItem(key) ?? '';
  }
  return JSON.stringify({ app: 'backend-lab', version: 1, exported: new Date().toISOString(), data: out }, null, 2);
}
export function importProgress(text: string): number {
  const parsed = JSON.parse(text) as { app?: string; data?: Record<string, string> };
  if (parsed.app !== 'backend-lab' || !parsed.data) throw new Error('This is not a Backend Lab progress file.');
  let n = 0;
  for (const [k, v] of Object.entries(parsed.data)) {
    if (!OWN.test(k) || typeof v !== 'string') continue;
    localStorage.setItem(k, v);
    n++;
  }
  return n;
}
export function resetProgress() {
  const keys: string[] = [];
  for (let k = 0; k < localStorage.length; k++) {
    const key = localStorage.key(k) ?? '';
    if (OWN.test(key) && !key.startsWith('backend-lab.studio')) keys.push(key);
  }
  for (const key of keys) localStorage.removeItem(key);
}

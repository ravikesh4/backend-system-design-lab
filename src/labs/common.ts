import type { MiniRedis } from '../engine/sim/redis';
import type { EdgeDef, NodeDef } from '../engine/types';

/** Node shorthand: id, label, kind (picks the icon), x%, y%, sub-label. */
export const n = (id: string, label: string, kind: string, x: number, y: number, sub?: string): NodeDef => ({ id, label, kind, x, y, sub });

/** Edges from "a-b" strings. Prefix with "~" for a dashed line. */
export const edges = (...pairs: string[]): EdgeDef[] =>
  pairs.map((p) => {
    const dashed = p.startsWith('~');
    const [from, to] = p.replace(/^~/, '').split('-');
    return { from, to, dashed };
  });

/** Public internet hop vs. same-datacenter hop, in simulated ms. */
export const WAN = 20;
export const LAN = 1;

/** Runs a tiny subset of redis-cli commands against MiniRedis. */
export function redisCli(r: MiniRedis, line: string): string {
  const [cmdRaw, ...args] = line.trim().split(/\s+/);
  const cmd = (cmdRaw ?? '').toUpperCase();
  switch (cmd) {
    case 'GET': {
      const v = r.get(args[0] ?? '');
      return v === null ? '(nil)' : JSON.stringify(v);
    }
    case 'SET': {
      const [k, v, ex, sec] = args;
      if (!k || v === undefined) return '(error) wrong number of arguments';
      r.set(k, v, ex?.toUpperCase() === 'EX' ? Number(sec) : undefined);
      return 'OK';
    }
    case 'DEL':
      return `(integer) ${r.del(...args)}`;
    case 'TTL':
      return `(integer) ${r.ttl(args[0] ?? '')}`;
    case 'EXPIRE':
      return `(integer) ${r.expire(args[0] ?? '', Number(args[1])) ? 1 : 0}`;
    case 'INCR':
      return `(integer) ${r.incr(args[0] ?? '')}`;
    case 'KEYS': {
      const pat = new RegExp('^' + (args[0] ?? '*').replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
      const ks = r.keys().filter((k) => pat.test(k));
      return ks.length ? ks.map((k, i) => `${i + 1}) "${k}"`).join('\n') : '(empty array)';
    }
    case 'FLUSHALL':
      r.flush();
      return 'OK';
    case 'DBSIZE':
      return `(integer) ${r.size}`;
    default:
      return `(error) unsupported command '${cmdRaw ?? ''}'. Try GET, SET k v EX 10, DEL, TTL, EXPIRE, INCR, KEYS *, DBSIZE, FLUSHALL`;
  }
}

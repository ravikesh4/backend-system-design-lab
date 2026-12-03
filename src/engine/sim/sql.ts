import initSqlJs from 'sql.js';
import type { Database, SqlJsStatic, SqlValue } from 'sql.js';
import type { Cell, Panel } from '../types';

let SQL: SqlJsStatic | null = null;

/** Loads the SQLite WebAssembly engine once. Browser passes the wasm URL; Node finds it itself. */
export async function loadSql(wasmUrl?: string): Promise<void> {
  if (SQL) return;
  SQL = await initSqlJs(wasmUrl ? { locateFile: () => wasmUrl } : undefined);
}

export type Row = Record<string, SqlValue>;
export type Param = SqlValue;

const cell = (v: SqlValue | undefined): Cell => (v instanceof Uint8Array ? `<${v.length} bytes>` : v);

/** A real SQLite database (sql.js) with small helpers and a query counter. */
export class SqlDb {
  db: Database;
  queries = 0;

  constructor(setup?: string) {
    if (!SQL) throw new Error('SQLite (sql.js) is not loaded yet');
    this.db = new SQL.Database();
    if (setup) this.db.exec(setup);
  }

  private select(sql: string, params: Param[]): Row[] {
    const st = this.db.prepare(sql);
    try {
      st.bind(params);
      const out: Row[] = [];
      while (st.step()) out.push(st.getAsObject() as Row);
      return out;
    } finally {
      st.free();
    }
  }

  /** SELECT with bound parameters (counts as a query). */
  all(sql: string, params: Param[] = []): Row[] {
    this.queries++;
    return this.select(sql, params);
  }

  get(sql: string, params: Param[] = []): Row | null {
    return this.all(sql, params)[0] ?? null;
  }

  /** INSERT / UPDATE / DELETE / DDL with bound parameters. */
  run(sql: string, params: Param[] = []): { changes: number; lastId: number } {
    this.queries++;
    this.db.run(sql, params);
    const changes = this.db.getRowsModified();
    const lastId = Number(this.db.exec('SELECT last_insert_rowid()')[0]?.values[0]?.[0] ?? 0);
    return { changes, lastId };
  }

  /** Runs raw SQL text, possibly several statements. Returns rows of the last result. */
  exec(sql: string): Row[] {
    this.queries++;
    const res = this.db.exec(sql);
    const last = res[res.length - 1];
    if (!last) return [];
    return last.values.map((v) => Object.fromEntries(last.columns.map((c, i) => [c, v[i]])));
  }

  /** Reads without counting a query (for drawing panels). */
  peek(sql: string, params: Param[] = []): Row[] {
    return this.select(sql, params);
  }

  /** EXPLAIN QUERY PLAN output from SQLite itself. */
  plan(sql: string, params: Param[] = []): string {
    return this.select('EXPLAIN QUERY PLAN ' + sql, params)
      .map((r) => String(r.detail))
      .join('\n');
  }

  columns(table: string): string[] {
    return this.select(`PRAGMA table_info(${table})`, []).map((r) => String(r.name));
  }

  /** Table panel from a SELECT. Survives a dropped table (SQL injection lab). */
  panel(
    table: string,
    opts: { title?: string; sql?: string; key?: string; note?: string; limit?: number; wide?: boolean } = {},
  ): Panel {
    const title = opts.title ?? `🗄️ ${table}`;
    try {
      const rows = this.select(opts.sql ?? `SELECT * FROM ${table} LIMIT ${opts.limit ?? 50}`, []);
      const columns = rows.length ? Object.keys(rows[0]) : this.columns(table);
      if (!columns.length) return { kind: 'table', title, columns: ['(table does not exist)'], rows: [], note: opts.note };
      const key = opts.key ?? columns[0];
      return {
        kind: 'table',
        title,
        columns,
        rows: rows.map((r) => columns.map((c) => cell(r[c]))),
        keys: rows.map((r) => `${table}:${String(r[key])}`),
        note: opts.note,
        wide: opts.wide,
      };
    } catch (e) {
      return { kind: 'table', title, columns: ['error'], rows: [[e instanceof Error ? e.message : String(e)]], note: opts.note };
    }
  }
}

export function timed<T>(fn: () => T): { result: T; ms: number } {
  const t0 = performance.now();
  const result = fn();
  return { result, ms: performance.now() - t0 };
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parseStep } from "../cloud/flow";
import { QUESTIONS as DESIGN_QUESTIONS } from "../interview/questions";
import { TimeView } from "./TimeView";
import type { Snapshot, Trace } from "../engine/types";
import { Caption, PlayerBar, Timeline } from "../ui/Controls";
import {
  BH,
  BW,
  center,
  Diagram,
  exitPoint,
  H,
  ICON,
  KIND_COLOR,
  TONE,
  W,
  type Pt,
} from "../ui/Diagram";
import { Panels } from "../ui/Panels";
import { applyAt, snapshotAt, usePlayer } from "../ui/usePlayer";
import { BLOCK, BLOCKS, blockOf, optionOf, type Block } from "./blocks";
import { deployPlan } from "./deploy";
import {
  edgeAsync,
  fmtWait,
  nodeLabel,
  RUSH_MINUTES,
  simulate,
  type DEdge,
  type DNode,
  type Design,
  type NodeResult,
  type SimResult,
  type Traffic,
} from "./sim";
import {
  TEMPLATES,
  templateDesign,
  type Journey,
  type Template,
} from "./templates";
import {
  autoJourney,
  deployJourney,
  edgeRate,
  fmtN,
  journeyTrace,
  overviewTrace,
  snapshotOf,
} from "./trace";
import {
  DEFAULT_ANSWERS,
  designFromAnswers,
  QUESTIONS,
  type Answers,
} from "./wizard";

type Mode = "beginner" | "pro";
type View = "examples" | "guide" | "editor";
type Sel = { kind: "node" | "edge"; id: string } | null;
type Edit = (fn: (d: Design) => Design, merge?: boolean) => void;

/* ---------------- storage ---------------- */

const KEY = "backend-lab.studio.v1";

interface Saved {
  name: string;
  design: Design;
  templateId?: string;
  at: number;
}

interface Stored {
  design: Design;
  templateId?: string;
  mode: Mode;
  library: Saved[];
  fresh: boolean;
}

const num = (v: unknown, def: number) =>
  typeof v === "number" && Number.isFinite(v) ? v : def;

/** Accepts only well-formed designs from storage. */
function clean(raw: any): Design | null {
  if (!raw || !Array.isArray(raw.nodes) || !Array.isArray(raw.edges))
    return null;
  const nodes: DNode[] = raw.nodes
    .filter(
      (n: any) =>
        n &&
        typeof n.id === "string" &&
        /^[\w-]+$/.test(n.id) &&
        BLOCK.has(n.type),
    )
    .map((n: any) => ({
      ...n,
      x: num(n.x, 50),
      y: num(n.y, 50),
      units: num(n.units, 1),
    }));
  const ids = new Set(nodes.map((n) => n.id));
  const edges: DEdge[] = raw.edges
    .filter((e: any) => e && ids.has(e.from) && ids.has(e.to))
    .map((e: any) => ({ ...e, id: String(e.id), share: num(e.share, 1) }));
  const t = raw.traffic ?? {};
  return {
    name: String(raw.name ?? "My design"),
    nodes,
    edges,
    traffic: {
      dau: num(t.dau, 100000),
      rpu: num(t.rpu, 30),
      peak: num(t.peak, 3),
      spike: num(t.spike, 1),
    },
  };
}

function loadStored(): Stored {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    const design = clean(raw?.design);
    if (design) {
      const library = (Array.isArray(raw.library) ? raw.library : [])
        .map((s: any) => ({
          name: String(s?.name ?? ""),
          design: clean(s?.design),
          templateId: s?.templateId,
          at: num(s?.at, 0),
        }))
        .filter((s: any) => s.name && s.design) as Saved[];
      return {
        design,
        templateId: TEMPLATES.some((t) => t.id === raw.templateId)
          ? raw.templateId
          : undefined,
        mode: raw.mode === "pro" ? "pro" : "beginner",
        library,
        fresh: false,
      };
    }
  } catch {
    /* ignore broken storage */
  }
  return {
    design: templateDesign(TEMPLATES[1]),
    templateId: TEMPLATES[1].id,
    mode: "beginner",
    library: [],
    fresh: true,
  };
}

/* ---------------- helpers ---------------- */

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const pct = (u: number) => `${Math.round(u * 100)}%`;
const money = (x: number) => `$${fmtN(x)}`;

function uniqueId(d: Design, type: string) {
  for (let k = 1; ; k++)
    if (!d.nodes.some((n) => n.id === `${type}-${k}`)) return `${type}-${k}`;
}

/** A free spot on the canvas, preferably to the right of `near`. */
function freeSpot(d: Design, near?: DNode): { x: number; y: number } {
  const free = (x: number, y: number) =>
    d.nodes.every((n) => Math.abs(n.x - x) >= 21 || Math.abs(n.y - y) >= 19);
  const cands: [number, number][] = [];
  if (near)
    for (const [dx, dy] of [
      [25, 0],
      [25, 25],
      [25, -25],
      [0, 25],
      [0, -25],
      [-25, 25],
      [25, 50],
      [25, -50],
    ])
      cands.push([near.x + dx, near.y + dy]);
  for (let y = 0; y <= 100; y += 25)
    for (let x = 0; x <= 100; x += 12.5) cands.push([x, y]);
  const ok = cands.find(
    ([x, y]) => x >= 0 && x <= 100 && y >= 0 && y <= 100 && free(x, y),
  );
  return ok ? { x: ok[0], y: ok[1] } : { x: 50, y: 50 };
}

function newNode(
  d: Design,
  type: string,
  pos: { x: number; y: number },
): DNode {
  const b = blockOf(type);
  return {
    id: uniqueId(d, type),
    type,
    x: pos.x,
    y: pos.y,
    units: b.units,
    autoscale: b.autoscale,
    multiAz: b.multiAz === "standby" ? true : undefined,
    hit: b.hit,
  };
}

function addEdge(d: Design, from: string, to: string): Design {
  if (from === to || d.edges.some((e) => e.from === from && e.to === to))
    return d;
  return {
    ...d,
    edges: [...d.edges, { id: `e-${from}-${to}`, from, to, share: 1 }],
  };
}

const patchNode = (d: Design, id: string, p: Partial<DNode>): Design => ({
  ...d,
  nodes: d.nodes.map((n) => (n.id === id ? { ...n, ...p } : n)),
});
const patchEdge = (d: Design, id: string, p: Partial<DEdge>): Design => ({
  ...d,
  edges: d.edges.map((e) => (e.id === id ? { ...e, ...p } : e)),
});

/** Node ids a journey needs that the design does not have. */
function missingFor(d: Design, j: Journey): string[] {
  const ids = new Set(d.nodes.map((n) => n.id));
  const need = new Set<string>();
  for (const line of j.steps) {
    const s = parseStep(line);
    for (const x of [s.from, ...s.to, ...(s.froms ?? [])])
      if (x && !ids.has(x)) need.add(x);
  }
  return [...need];
}

function statusWord(
  b: Block,
  r: NodeResult | undefined,
  mode: Mode,
): string | null {
  if (!r || b.role === "passive") return null;
  if (b.role === "source") return `${fmtN(r.load)} req/s`;
  if (r.status === "idle") return "no traffic";
  const u = Number.isFinite(r.capacity) ? pct(r.util) : "";
  if (mode === "pro") return `${fmtN(r.load)}/s${u ? ` · ${u}` : ""}`;
  if (b.role === "gate")
    return r.waiting > 0 ? "full · people wait" : `OK · ${u}`;
  if (r.status === "over") return "Overloaded";
  if (r.backlog > 0) return "falling behind";
  if (r.status === "warn") return `Busy · ${u}`;
  return u && r.util >= 0.01 ? `OK · ${u}` : "OK";
}

/* ---------------- main component ---------------- */

export function Studio({ open }: { open?: string }) {
  const initial = useMemo(loadStored, []);
  const [design, setDesign] = useState<Design>(initial.design);
  const [templateId, setTemplateId] = useState<string | undefined>(
    initial.templateId,
  );
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [library, setLibrary] = useState<Saved[]>(initial.library);
  const [view, setView] = useState<View>(initial.fresh ? "examples" : "editor");
  const [sel, setSel] = useState<Sel>(null);
  const [tab, setTab] = useState<"blocks" | "selected" | "about">("blocks");
  const [watch, setWatch] = useState(false);
  const [overTime, setOverTime] = useState(false);
  const [why, setWhy] = useState<string[] | null>(null);
  const [flash, setFlash] = useState("");
  const designRef = useRef(design);
  const past = useRef<Design[]>([]);
  const [, bump] = useState(0);

  const sim = useMemo(() => simulate(design), [design]);
  const template = TEMPLATES.find((t) => t.id === templateId);

  useEffect(() => {
    // A first-time visitor who has not changed anything keeps seeing the examples page.
    const untouched =
      initial.fresh &&
      design === initial.design &&
      mode === initial.mode &&
      library === initial.library &&
      templateId === initial.templateId;
    if (untouched) return;
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({ design, templateId, mode, library }),
      );
    } catch {
      /* storage full or blocked: designs just are not kept */
    }
  }, [initial, design, templateId, mode, library]);

  const edit: Edit = useCallback((fn, merge = false) => {
    const cur = designRef.current;
    const next = fn(cur);
    if (next === cur) return;
    if (!merge) {
      past.current.push(cur);
      if (past.current.length > 100) past.current.shift();
    }
    designRef.current = next;
    setDesign(next);
  }, []);

  const replace = useCallback(
    (d: Design, tid: string | undefined, whyList: string[] | null = null) => {
      edit(() => d);
      setTemplateId(tid);
      setWhy(whyList);
      setSel(null);
      setWatch(false);
      setOverTime(false);
      setView("editor");
      setTab("about");
    },
    [edit],
  );

  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev) return;
    designRef.current = prev;
    setDesign(prev);
    setSel((s) =>
      s &&
      (s.kind === "node" ? prev.nodes : prev.edges).some((x) => x.id === s.id)
        ? s
        : null,
    );
    bump((v) => v + 1);
  }, []);

  const select = useCallback((s: Sel) => {
    setSel(s);
    setTab((t) => (s ? "selected" : t === "selected" ? "blocks" : t));
  }, []);

  const remove = useCallback(
    (s: NonNullable<Sel>) => {
      edit((d) =>
        s.kind === "node"
          ? {
              ...d,
              nodes: d.nodes.filter((n) => n.id !== s.id),
              edges: d.edges.filter((e) => e.from !== s.id && e.to !== s.id),
            }
          : { ...d, edges: d.edges.filter((e) => e.id !== s.id) },
      );
      select(null);
    },
    [edit, select],
  );

  const addBlock = useCallback(
    (type: string, pos?: { x: number; y: number }, from?: string) => {
      const d0 = designRef.current;
      const near = from ? d0.nodes.find((n) => n.id === from) : undefined;
      const node = newNode(d0, type, pos ?? freeSpot(d0, near));
      edit((d) => {
        const withNode = { ...d, nodes: [...d.nodes, node] };
        return from ? addEdge(withNode, from, node.id) : withNode;
      });
      return node.id;
    },
    [edit],
  );

  // #/cloud/studio/<example> or #/cloud/studio/guide opens directly.
  useEffect(() => {
    if (!open) return;
    const t = TEMPLATES.find((x) => x.id === open);
    if (t) replace(templateDesign(t), t.id);
    else if (open === "guide") setView("guide");
    else if (open === "examples") setView("examples");
    history.replaceState(null, "", "#/cloud/studio");
  }, [open, replace]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        view !== "editor"
      )
        return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
      } else if (
        !watch &&
        sel &&
        (e.key === "Delete" || e.key === "Backspace")
      ) {
        e.preventDefault();
        remove(sel);
      } else if (e.key === "Escape") select(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, watch, sel, undo, remove, select]);

  const save = () => {
    const name = design.name.trim() || "My design";
    setLibrary((lib) =>
      [
        { name, design, templateId, at: Date.now() },
        ...lib.filter((s) => s.name !== name),
      ].slice(0, 30),
    );
    setFlash(`Saved “${name}” in this browser`);
    setTimeout(() => setFlash(""), 2500);
  };

  return (
    <div className="lab studio">
      <header className="lab-head">
        <div>
          <div className="crumbs">
            <a href="#/cloud">Cloud services</a> · System Design Studio
          </div>
          <h2>🧱 System Design Studio</h2>
          <p className="summary">
            Combine cloud services into a complete system, send users through it
            and see what breaks: load on every part, latency, failed requests
            and monthly cost. Start from a real-world example, answer a few
            questions, or drag blocks onto the canvas yourself.
          </p>
        </div>
        <div className="head-tools">
          <div
            className="seg"
            title="Beginner explains every block in plain words. Pro shows all the numbers."
          >
            <button
              className={mode === "beginner" ? "on" : ""}
              onClick={() => setMode("beginner")}
            >
              🌱 Beginner
            </button>
            <button
              className={mode === "pro" ? "on" : ""}
              onClick={() => setMode("pro")}
            >
              🛠 Pro
            </button>
          </div>
        </div>
      </header>

      <div className="studio-tabs">
        <button
          className={view === "examples" ? "on" : ""}
          onClick={() => setView("examples")}
        >
          📚 Real-world examples
        </button>
        <button
          className={view === "guide" ? "on" : ""}
          onClick={() => setView("guide")}
        >
          🧭 Guided setup
        </button>
        <button
          className={view === "editor" ? "on" : ""}
          onClick={() => setView("editor")}
        >
          ✏️ Editor <span className="muted">· {design.name}</span>
        </button>
      </div>

      {view === "examples" && (
        <Gallery
          onOpen={(t) => replace(templateDesign(t), t.id)}
          onGuide={() => setView("guide")}
          onBlank={() =>
            replace(
              { ...structuredClone(BLANK), traffic: { ...BLANK.traffic } },
              undefined,
            )
          }
        />
      )}
      {view === "guide" && (
        <Guide mode={mode} onOpen={(d, w, tid) => replace(d, tid, w)} />
      )}
      {view === "editor" && (
        <Editor
          design={design}
          sim={sim}
          mode={mode}
          template={template}
          why={why}
          sel={sel}
          tab={tab}
          watch={watch}
          library={library}
          flash={flash}
          canUndo={past.current.length > 0}
          setTab={setTab}
          setWatch={setWatch}
          overTime={overTime}
          setOverTime={setOverTime}
          select={select}
          edit={edit}
          undo={undo}
          remove={remove}
          addBlock={addBlock}
          save={save}
          load={(s) => replace(structuredClone(s.design), s.templateId)}
          blank={() =>
            replace(
              { ...structuredClone(BLANK), traffic: { ...BLANK.traffic } },
              undefined,
            )
          }
          reset={() =>
            template && replace(templateDesign(template), template.id)
          }
        />
      )}
    </div>
  );
}

const BLANK: Design = {
  name: "My design",
  nodes: [],
  edges: [],
  traffic: { dau: 100000, rpu: 30, peak: 3, spike: 1 },
};

/* ---------------- examples ---------------- */

function Gallery({
  onOpen,
  onGuide,
  onBlank,
}: {
  onOpen: (t: Template) => void;
  onGuide: () => void;
  onBlank: () => void;
}) {
  const stats = useMemo(
    () => new Map(TEMPLATES.map((t) => [t.id, simulate(templateDesign(t))])),
    [],
  );
  return (
    <>
      <p className="summary small-p">
        Each example is a simplified version of how a real company or sector
        builds the system, with the reasoning and sources. Open one to change
        it, raise the traffic until it breaks, and watch requests move through
        it.
      </p>
      <div className="tpl-grid">
        <button className="tpl-card start" onClick={onGuide}>
          <div className="tpl-title">🧭 Guided setup</div>
          <div className="tpl-sum">
            Not sure where to start? Answer six questions (what you build, how
            many users, your team) and get a design with the reasons for every
            choice.
          </div>
          <span className="tpl-go">Start the guide →</span>
        </button>
        <button className="tpl-card start" onClick={onBlank}>
          <div className="tpl-title">⬜ Start from scratch</div>
          <div className="tpl-sum">
            An empty canvas. Drag blocks in, connect them and set the traffic.
            The advice panel tells you what is missing.
          </div>
          <span className="tpl-go">Open an empty canvas →</span>
        </button>
        {TEMPLATES.map((t) => {
          const r = stats.get(t.id)!;
          return (
            <button key={t.id} className="tpl-card" onClick={() => onOpen(t)}>
              <div className="tpl-title">
                {t.icon} {t.name}
              </div>
              <div className="tpl-chips">
                <span className="chip">{t.sector}</span>
                <span className={`chip lvl-${t.level.toLowerCase()}`}>
                  {t.level}
                </span>
              </div>
              <div className="tpl-sum">{t.summary}</div>
              <div className="tpl-stats">
                <span>👥 {fmtN(t.traffic.dau)} users/day</span>
                <span>⚡ {fmtN(r.peakRps)} req/s at peak</span>
                <span>💵 ~{money(r.monthlyCost)}/month</span>
              </div>
              <span className="tpl-go">Open in the editor →</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

/* ---------------- guided setup ---------------- */

function Guide({
  mode,
  onOpen,
}: {
  mode: Mode;
  onOpen: (d: Design, why: string[], templateId: string) => void;
}) {
  const [a, setA] = useState<Answers>(DEFAULT_ANSWERS);
  const out = useMemo(() => designFromAnswers(a), [a]);
  const r = useMemo(() => simulate(out.design), [out]);
  const snap = useMemo(() => snapshotOf(out.design, r), [out, r]);
  return (
    <div className="guide-grid">
      <section className="panel guide-q">
        <h4>Tell us about your product</h4>
        {QUESTIONS.map((q, k) => (
          <label key={q.id} className="field">
            <span className="q-text">
              {k + 1}. {q.text}
            </span>
            <select
              value={a[q.id]}
              onChange={(e) => setA((s) => ({ ...s, [q.id]: e.target.value }))}
            >
              {q.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <span className="muted">{q.help}</span>
          </label>
        ))}
        <button
          className="primary wide"
          onClick={() => onOpen(out.design, out.why, a.build)}
        >
          Open this design in the editor →
        </button>
        <p className="muted small">
          The preview updates as you answer. In the editor you can change every
          block, raise traffic and watch requests flow.
        </p>
      </section>
      <div className="guide-out">
        <div className="diagram-card">
          <Diagram snap={snap} step={null} p={1} />
        </div>
        <Summary r={r} mode={mode} />
        <section className="panel">
          <h4>Why this design</h4>
          <ol className="why-list">
            {out.why.map((w, k) => (
              <li key={k}>{w}</li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}

/* ---------------- editor ---------------- */

interface EditorProps {
  design: Design;
  sim: SimResult;
  mode: Mode;
  template?: Template;
  why: string[] | null;
  sel: Sel;
  tab: "blocks" | "selected" | "about";
  watch: boolean;
  library: Saved[];
  flash: string;
  canUndo: boolean;
  setTab: (t: "blocks" | "selected" | "about") => void;
  setWatch: (b: boolean) => void;
  overTime: boolean;
  setOverTime: (b: boolean) => void;
  select: (s: Sel) => void;
  edit: Edit;
  undo: () => void;
  remove: (s: NonNullable<Sel>) => void;
  addBlock: (
    type: string,
    pos?: { x: number; y: number },
    from?: string,
  ) => string;
  save: () => void;
  load: (s: Saved) => void;
  blank: () => void;
  reset: () => void;
}

function Editor(p: EditorProps) {
  const { design, sim, mode, template, sel, edit } = p;
  const selNode =
    sel?.kind === "node"
      ? design.nodes.find((n) => n.id === sel.id)
      : undefined;
  const selEdge =
    sel?.kind === "edge"
      ? design.edges.find((e) => e.id === sel.id)
      : undefined;
  return (
    <>
      <div className="studio-bar">
        <input
          className="name-input"
          value={design.name}
          onChange={(e) => edit((d) => ({ ...d, name: e.target.value }), true)}
          aria-label="Design name"
        />
        <button
          onClick={p.undo}
          disabled={!p.canUndo}
          title="Undo (⌘Z / Ctrl+Z)"
        >
          ↶ Undo
        </button>
        <button onClick={p.save} title="Keep this design in this browser">
          💾 Save
        </button>
        {p.library.length > 0 && (
          <select
            className="lib-select"
            value=""
            onChange={(e) => {
              const s = p.library.find((x) => x.name === e.target.value);
              if (s) p.load(s);
            }}
          >
            <option value="">📂 My designs ({p.library.length})</option>
            {p.library.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
        )}
        <button
          onClick={p.blank}
          title="Start an empty design (Undo brings the current one back)"
        >
          ⬜ New
        </button>
        {template && (
          <button
            onClick={p.reset}
            title={`Reload the original ${template.name} example`}
          >
            ↺ Reset example
          </button>
        )}
        {p.flash && <span className="flash">✓ {p.flash}</span>}
        <span className="grow" />
        <div className="seg big">
          <button
            className={!p.watch && !p.overTime ? "on" : ""}
            onClick={() => (p.setWatch(false), p.setOverTime(false))}
          >
            ✏️ Build
          </button>
          <button
            className={p.watch && !p.overTime ? "on" : ""}
            onClick={() => (p.setWatch(true), p.setOverTime(false))}
          >
            ▶ Watch it run
          </button>
          <button
            className={p.overTime ? "on" : ""}
            onClick={() => (p.setOverTime(true), p.setWatch(false))}
            title="Run the design minute by minute with traffic changes and faults"
          >
            ⏱ Over time
          </button>
        </div>
      </div>

      {p.overTime ? (
        <TimeView design={design} />
      ) : p.watch ? (
        <Watch design={design} sim={sim} template={template} />
      ) : (
        <div className="stage studio-stage">
          <div className="stage-main">
            <Canvas
              design={design}
              sim={sim}
              mode={mode}
              sel={sel}
              select={p.select}
              edit={edit}
              addBlock={p.addBlock}
            />
            <div className="canvas-help">
              <span>
                <b>Drag</b> a block from the right onto the canvas (or click it)
              </span>
              <span>
                drag the <b className="dot-plus">+</b> on a block to another
                block to connect them
              </span>
              <span>
                click a block or line to change it · <kbd>Delete</kbd> removes ·{" "}
                <kbd>⌘Z</kbd> undoes
              </span>
              <span className="legend-lines">
                <svg width="34" height="8">
                  <line
                    x1="0"
                    y1="4"
                    x2="34"
                    y2="4"
                    stroke="#64748b"
                    strokeWidth="2"
                  />
                </svg>
                waits for the answer
                <svg width="34" height="8">
                  <line
                    x1="0"
                    y1="4"
                    x2="34"
                    y2="4"
                    stroke={TONE.event}
                    strokeWidth="2"
                    strokeDasharray="6 5"
                  />
                </svg>
                asynchronous
              </span>
            </div>
          </div>
          <aside className="side studio-side">
            <div className="side-tabs">
              <button
                className={p.tab === "blocks" ? "on" : ""}
                onClick={() => p.setTab("blocks")}
              >
                ➕ Blocks
              </button>
              <button
                className={p.tab === "selected" ? "on" : ""}
                onClick={() => p.setTab("selected")}
                disabled={!sel}
              >
                🔧 Selected
              </button>
              <button
                className={p.tab === "about" ? "on" : ""}
                onClick={() => p.setTab("about")}
              >
                📖 About
              </button>
            </div>
            {p.tab === "blocks" && (
              <Palette mode={mode} addBlock={p.addBlock} />
            )}
            {p.tab === "selected" && selNode && (
              <NodeInspector key={selNode.id} node={selNode} {...p} />
            )}
            {p.tab === "selected" && selEdge && (
              <EdgeInspector key={selEdge.id} e={selEdge} {...p} />
            )}
            {p.tab === "selected" && !selNode && !selEdge && (
              <div className="empty">
                Click a block or a connection on the canvas.
              </div>
            )}
            {p.tab === "about" && <About template={template} why={p.why} />}
          </aside>
        </div>
      )}

      <div className="lower studio-lower">
        <Results
          design={design}
          sim={sim}
          mode={mode}
          select={(id) => (p.setWatch(false), p.select({ kind: "node", id }))}
          edit={edit}
        />
        <TrafficPanel t={design.traffic} r={sim} mode={mode} edit={edit} />
      </div>
      <DeployPlan design={design} />
      <section className="learn studio-note">
        <h3>About the numbers</h3>
        <p>
          This is a capacity model, not a benchmark. Each block has a typical
          throughput per unit, a latency and rounded us-east-1 prices. Traffic
          is pushed along the connections at the busiest moment: caches and CDNs
          pass on only their misses, a waiting room passes on at most its admit
          rate, queues accept everything and let workers catch up. Autoscaling
          adds units up to the max to stay near 70% busy. Latency grows as a
          part gets busy. Monthly cost uses the average load, not the peak. Real
          systems also depend on data size, query shapes, network transfer and
          discounts, so use the numbers to compare designs and find bottlenecks,
          then load test the real thing.
        </p>
      </section>
    </>
  );
}

/* ---------------- canvas ---------------- */

type Drag =
  | {
      kind: "move";
      id: string;
      ox: number;
      oy: number;
      sx: number;
      sy: number;
      moved: boolean;
    }
  | { kind: "link"; from: string }
  | null;

function Canvas({
  design,
  sim,
  mode,
  sel,
  select,
  edit,
  addBlock,
}: {
  design: Design;
  sim: SimResult;
  mode: Mode;
  sel: Sel;
  select: (s: Sel) => void;
  edit: Edit;
  addBlock: EditorProps["addBlock"];
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag>(null);
  const [link, setLink] = useState<{
    from: string;
    x: number;
    y: number;
    over?: string;
  } | null>(null);
  const [dropHint, setDropHint] = useState(false);
  const byId = new Map(design.nodes.map((n) => [n.id, n]));

  const toSvg = (e: { clientX: number; clientY: number }): Pt => {
    const m = svgRef.current?.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: q.x, y: q.y };
  };
  const toPct = (q: Pt) => ({
    x: clamp(Math.round(((q.x - 90) / (W - 180)) * 100), 0, 100),
    y: clamp(Math.round(((q.y - 52) / (H - 104)) * 100), 0, 100),
  });
  const nodeAt = (q: Pt) =>
    [...design.nodes].reverse().find((n) => {
      const c = center(n);
      return (
        Math.abs(q.x - c.x) <= BW / 2 + 4 && Math.abs(q.y - c.y) <= BH / 2 + 4
      );
    });

  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const q = toSvg(e);
    if (d.kind === "move") {
      if (!d.moved && Math.hypot(q.x - d.sx, q.y - d.sy) < 4) return;
      const first = !d.moved;
      d.moved = true;
      const pos = toPct({ x: q.x - d.ox, y: q.y - d.oy });
      edit((x) => patchNode(x, d.id, pos), !first);
    } else setLink({ from: d.from, x: q.x, y: q.y, over: nodeAt(q)?.id });
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.kind === "move") {
      if (!d.moved) select({ kind: "node", id: d.id });
      return;
    }
    setLink(null);
    const target = nodeAt(toSvg(e));
    if (target && target.id !== d.from)
      edit((x) => addEdge(x, d.from, target.id));
  };

  const linkFrom = link ? byId.get(link.from) : undefined;

  return (
    <div className={`diagram-card canvas-card${dropHint ? " drop" : ""}`}>
      <svg
        ref={svgRef}
        className="diagram canvas"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => {
          drag.current = null;
          setLink(null);
        }}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes("text/plain")) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          setDropHint(true);
        }}
        onDragLeave={() => setDropHint(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDropHint(false);
          const type = e.dataTransfer.getData("text/plain");
          if (BLOCK.has(type))
            select({ kind: "node", id: addBlock(type, toPct(toSvg(e))) });
        }}
      >
        <defs>
          {(["muted", "err", "event", "sel"] as const).map((k) => (
            <marker
              key={k}
              id={`cv-${k}`}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path
                d="M0,0 L10,5 L0,10 z"
                fill={
                  k === "muted" ? "#64748b" : k === "sel" ? "#facc15" : TONE[k]
                }
              />
            </marker>
          ))}
          <pattern
            id="cv-grid"
            width="40"
            height="40"
            patternUnits="userSpaceOnUse"
          >
            <path d="M40 0H0V40" fill="none" stroke="#1e293b" strokeWidth="1" />
          </pattern>
        </defs>
        <rect
          width={W}
          height={H}
          fill="url(#cv-grid)"
          opacity="0.6"
          onPointerDown={() => select(null)}
        />
        {!design.nodes.length && (
          <text x={W / 2} y={H / 2} className="canvas-empty">
            Drag blocks here from the list on the right, or open an example
          </text>
        )}

        {design.edges.map((e) => {
          const a = byId.get(e.from);
          const b = byId.get(e.to);
          if (!a || !b) return null;
          const ca = center(a);
          const cb = center(b);
          const pa = exitPoint(ca, cb);
          const pb = exitPoint(cb, ca, 9);
          const isSel = sel?.kind === "edge" && sel.id === e.id;
          const over = sim.nodes[e.to]?.status === "over";
          const asyncE = edgeAsync(design, e);
          const k = isSel ? "sel" : over ? "err" : asyncE ? "event" : "muted";
          const color = isSel
            ? "#facc15"
            : over
              ? TONE.err
              : asyncE
                ? TONE.event
                : "#64748b";
          const rate = edgeRate(design, sim, e);
          const label =
            mode === "pro"
              ? `${fmtN(rate)}/s${e.share !== 1 ? ` (×${e.share})` : ""}`
              : e.share !== 1
                ? `×${e.share}`
                : "";
          return (
            <g
              key={e.id}
              className="cv-edge"
              onPointerDown={(ev) => (
                ev.stopPropagation(),
                select({ kind: "edge", id: e.id })
              )}
            >
              <line
                x1={pa.x}
                y1={pa.y}
                x2={pb.x}
                y2={pb.y}
                stroke="transparent"
                strokeWidth={16}
              />
              <line
                x1={pa.x}
                y1={pa.y}
                x2={pb.x}
                y2={pb.y}
                stroke={color}
                strokeWidth={isSel ? 3 : 2}
                strokeDasharray={asyncE ? "7 6" : undefined}
                markerEnd={`url(#cv-${k})`}
              />
              {label && (
                <text
                  x={(pa.x + pb.x) / 2}
                  y={(pa.y + pb.y) / 2 - 7}
                  className="edge-label"
                  fill={color}
                >
                  {label}
                </text>
              )}
            </g>
          );
        })}

        {linkFrom && link && (
          <line
            className="cv-link"
            x1={Math.min(center(linkFrom).x + BW / 2 + 7, W - 11)}
            y1={center(linkFrom).y}
            x2={link.x}
            y2={link.y}
            stroke="#facc15"
            strokeWidth={2.5}
            strokeDasharray="6 5"
            markerEnd="url(#cv-sel)"
          />
        )}

        {design.nodes.map((n) => {
          const b = blockOf(n.type);
          const o = optionOf(n.type, n.option);
          const r = sim.nodes[n.id];
          const c = center(n);
          const color = KIND_COLOR[b.kind] ?? "#64748b";
          const isSel = sel?.kind === "node" && sel.id === n.id;
          const st = r?.status;
          const stroke = isSel
            ? "#facc15"
            : link?.over === n.id && link.from !== n.id
              ? "#facc15"
              : st === "over"
                ? TONE.err
                : st === "warn" || (r?.backlog ?? 0) > 0
                  ? TONE.warn
                  : color;
          const tone =
            st === "over"
              ? TONE.err
              : st === "warn" || (r?.backlog ?? 0) > 0
                ? TONE.warn
                : st === "idle"
                  ? TONE.info
                  : b.role === "source"
                    ? TONE.req
                    : TONE.ok;
          const label = nodeLabel(n);
          const short = label.length > 18 ? label.slice(0, 17) + "…" : label;
          const sub =
            b.role === "source"
              ? n.units !== 1
                ? `${Math.round(n.units * 1000) / 10}% of traffic`
                : "traffic source"
              : o.name.replace(/\s*\(.*\)$/, "");
          const badge = statusWord(b, r, mode);
          const bw = badge ? badge.length * 6.3 + 18 : 0;
          return (
            <g
              key={n.id}
              className={`node snode${isSel ? " selected" : ""}`}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.stopPropagation();
                const q = toSvg(e);
                drag.current = {
                  kind: "move",
                  id: n.id,
                  ox: q.x - c.x,
                  oy: q.y - c.y,
                  sx: q.x,
                  sy: q.y,
                  moved: false,
                };
                svgRef.current?.setPointerCapture(e.pointerId);
              }}
            >
              <title>{`${label}: ${b.guide}`}</title>
              <g transform={`translate(${c.x - BW / 2}, ${c.y - BH / 2})`}>
                <rect
                  width={BW}
                  height={BH}
                  rx={12}
                  className="node-box"
                  stroke={stroke}
                  strokeWidth={isSel ? 2.6 : 1.6}
                  strokeDasharray={isSel ? "6 4" : undefined}
                />
                <rect
                  width={5}
                  height={BH - 20}
                  x={0}
                  y={10}
                  rx={2}
                  fill={color}
                />
                <text x={14} y={37} fontSize={22}>
                  {ICON[b.kind] ?? "🔷"}
                </text>
                <text
                  x={46}
                  y={25}
                  className="node-label"
                  fontSize={short.length > 15 ? 11.5 : 13}
                >
                  {short}
                </text>
                <text x={46} y={42} className="node-sub">
                  {sub.length > 22 ? sub.slice(0, 21) + "…" : sub}
                </text>
                {mode === "pro" &&
                  r &&
                  !o.serverless &&
                  b.role !== "source" &&
                  b.role !== "passive" && (
                    <text x={BW - 8} y={15} className="node-units">
                      ×{r.units}
                    </text>
                  )}
              </g>
              {badge && (
                <g transform={`translate(${c.x}, ${c.y + BH / 2 + 13})`}>
                  <rect
                    x={-bw / 2}
                    y={-10}
                    width={bw}
                    height={20}
                    rx={10}
                    className="badge-bg"
                    stroke={tone}
                  />
                  <text className="badge-text" fill={tone} y={4}>
                    {badge}
                  </text>
                </g>
              )}
              {b.role !== "passive" && (
                <g
                  className="link-handle"
                  transform={`translate(${Math.min(c.x + BW / 2 + 7, W - 11)}, ${c.y})`}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.stopPropagation();
                    drag.current = { kind: "link", from: n.id };
                    const q = toSvg(e);
                    setLink({ from: n.id, x: q.x, y: q.y });
                    svgRef.current?.setPointerCapture(e.pointerId);
                  }}
                >
                  <title>Drag to another block to connect</title>
                  <circle r={10} />
                  <text y={5}>+</text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ---------------- side panels ---------------- */

const GROUPS: Block["group"][] = ["Entry", "Compute", "Data", "Async", "Other"];
const GROUP_NAME: Record<Block["group"], string> = {
  Entry: "Front door",
  Compute: "Compute",
  Data: "Data",
  Async: "Queues & events",
  Other: "Other",
};

function Palette({
  mode,
  addBlock,
}: {
  mode: Mode;
  addBlock: EditorProps["addBlock"];
}) {
  return (
    <div className="palette">
      <p className="muted small">
        Drag a block onto the canvas, or click to add it.
      </p>
      {GROUPS.map((g) => (
        <div key={g} className="pal-group">
          <div className="pal-head">{GROUP_NAME[g]}</div>
          <div className={`pal-items${mode === "pro" ? " compact" : ""}`}>
            {BLOCKS.filter((b) => b.group === g).map((b) => (
              <button
                key={b.type}
                className="pal-item"
                draggable
                title={b.guide}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", b.type);
                  e.dataTransfer.effectAllowed = "copy";
                }}
                onClick={() => addBlock(b.type)}
                style={{ borderLeftColor: KIND_COLOR[b.kind] ?? "#64748b" }}
              >
                <span className="pal-name">
                  {ICON[b.kind] ?? "🔷"} {b.name}
                </span>
                {mode === "beginner" && (
                  <span className="pal-guide">{b.guide.split(". ")[0]}.</span>
                )}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Num({
  value,
  onChange,
  min = 0,
  max,
  step = 1,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <input
      type="number"
      value={text}
      min={min}
      max={max}
      step={step}
      onChange={(e) => {
        setText(e.target.value);
        const v = Number(e.target.value);
        if (
          e.target.value !== "" &&
          Number.isFinite(v) &&
          v >= min &&
          (max === undefined || v <= max)
        )
          onChange(v);
      }}
      onBlur={() => setText(String(value))}
    />
  );
}

function NodeInspector({
  node: n,
  design,
  sim,
  mode,
  edit,
  select,
  remove,
  addBlock,
}: EditorProps & { node: DNode }) {
  const b = blockOf(n.type);
  const o = optionOf(n.type, n.option);
  const r = sim.nodes[n.id];
  const outs = design.edges.filter((e) => e.from === n.id);
  const ins = design.edges.filter((e) => e.to === n.id);
  const others = design.nodes.filter(
    (x) => x.id !== n.id && !outs.some((e) => e.to === x.id),
  );
  const byId = new Map(design.nodes.map((x) => [x.id, x]));
  const set = (patch: Partial<DNode>, merge = false) =>
    edit((d) => patchNode(d, n.id, patch), merge);
  const canScale =
    !o.serverless &&
    (b.role === "service" || b.role === "cache" || b.role === "async");
  return (
    <div className="inspector">
      <div className="insp-head">
        <span className="insp-icon">{ICON[b.kind] ?? "🔷"}</span>
        <input
          value={n.label ?? ""}
          placeholder={b.name}
          onChange={(e) => set({ label: e.target.value || undefined }, true)}
          aria-label="Block name"
        />
      </div>
      <div className="insp-kind">
        {b.name}
        {r && r.status === "over" && (
          <span className="status bad-pill">overloaded</span>
        )}
      </div>
      <p className="insp-guide">{b.guide}</p>

      {b.options.length > 1 ? (
        <label className="field">
          <span>Service</span>
          <select
            value={o.id}
            onChange={(e) => set({ option: e.target.value })}
          >
            {b.options.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        b.role !== "source" && <div className="field">{o.name}</div>
      )}
      {b.role !== "source" && (
        <p className="muted small insp-note">
          {o.note}
          {o.svc && (
            <>
              {" "}
              <a href={`#/cloud/${o.svc}`}>How it works →</a>
            </>
          )}
        </p>
      )}

      <div className="insp-grid">
        {b.role === "source" ? (
          <label className="field">
            <span>Share of all traffic (1 = 100%)</span>
            <Num
              value={n.units}
              step={0.05}
              min={0}
              onChange={(v) => set({ units: v })}
            />
          </label>
        ) : (
          b.role !== "passive" && (
            <label className="field">
              <span>
                {o.serverless ? `Quota (${b.unitLabel})` : b.unitLabel}
              </span>
              <Num
                value={n.units}
                min={1}
                step={1}
                onChange={(v) => set({ units: Math.max(1, Math.round(v)) })}
              />
            </label>
          )
        )}
        {canScale && (
          <label className="chk">
            <input
              type="checkbox"
              checked={!!n.autoscale}
              onChange={(e) => set({ autoscale: e.target.checked })}
            />{" "}
            Autoscale
          </label>
        )}
        {canScale && n.autoscale && (
          <label className="field">
            <span>Max units</span>
            <Num
              value={n.maxUnits ?? Math.max(50, n.units * 4)}
              min={1}
              onChange={(v) => set({ maxUnits: Math.max(1, Math.round(v)) })}
            />
          </label>
        )}
        {b.multiAz === "standby" && !o.serverless && (
          <label
            className="chk"
            title="A standby copy in another Availability Zone takes over in about a minute if the primary fails. Doubles instance cost."
          >
            <input
              type="checkbox"
              checked={!!n.multiAz}
              onChange={(e) => set({ multiAz: e.target.checked })}
            />{" "}
            Multi-AZ standby
          </label>
        )}
        {b.role === "cache" && (
          <label className="field wide">
            <span>
              Hit rate: <b>{pct(n.hit ?? b.hit ?? 0.8)}</b> of requests answered{" "}
              {b.type === "cdn" ? "at the edge" : "from memory"}
            </span>
            <input
              type="range"
              min={0}
              max={0.99}
              step={0.01}
              value={n.hit ?? b.hit ?? 0.8}
              onChange={(e) => set({ hit: Number(e.target.value) }, true)}
            />
          </label>
        )}
      </div>

      {r && b.role !== "passive" && (
        <div className="insp-res">
          <h4>At peak</h4>
          <NodeNumbers b={b} r={r} mode={mode} />
        </div>
      )}

      {b.role !== "passive" && (
        <div className="insp-links">
          <h4>Connections</h4>
          {!ins.length && !outs.length && (
            <div className="empty">
              None yet. Drag the + on the block to another block.
            </div>
          )}
          <ul className="conn-list">
            {ins.map((e) => (
              <li key={e.id}>
                <button
                  className="link-btn"
                  onClick={() => select({ kind: "edge", id: e.id })}
                >
                  ← from {nodeLabel(byId.get(e.from)!)}
                  {e.share !== 1 ? ` ×${e.share}` : ""}
                </button>
              </li>
            ))}
            {outs.map((e) => (
              <li key={e.id}>
                <button
                  className="link-btn"
                  onClick={() => select({ kind: "edge", id: e.id })}
                >
                  → to {nodeLabel(byId.get(e.to)!)}
                  {e.share !== 1 ? ` ×${e.share}` : ""}
                  {edgeAsync(design, e) ? " (async)" : ""}
                </button>
              </li>
            ))}
          </ul>
          {others.length > 0 && (
            <select
              value=""
              onChange={(e) =>
                e.target.value && edit((d) => addEdge(d, n.id, e.target.value))
              }
            >
              <option value="">Connect to…</option>
              {others.map((x) => (
                <option key={x.id} value={x.id}>
                  {nodeLabel(x)}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {b.next.length > 0 && (
        <div className="insp-next">
          <h4>Usually comes next</h4>
          <div className="next-btns">
            {b.next.map((t) => {
              const nb = blockOf(t);
              return (
                <button
                  key={t}
                  title={nb.guide}
                  onClick={() =>
                    select({ kind: "node", id: addBlock(t, undefined, n.id) })
                  }
                >
                  + {ICON[nb.kind] ?? ""} {nb.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <button
        className="danger wide"
        onClick={() => remove({ kind: "node", id: n.id })}
      >
        🗑 Delete this block
      </button>
    </div>
  );
}

function NodeNumbers({ b, r, mode }: { b: Block; r: NodeResult; mode: Mode }) {
  const rows: [string, string, string?][] = [];
  rows.push([
    b.role === "source" ? "Sends" : "Receives",
    `${fmtN(r.load)} req/s`,
  ]);
  if (b.role !== "source") {
    if (Number.isFinite(r.capacity))
      rows.push(["Can handle", `${fmtN(r.capacity)} req/s`]);
    if (Number.isFinite(r.capacity))
      rows.push([
        "Busy",
        pct(r.util),
        r.status === "over" ? "err" : r.status === "warn" ? "warn" : "ok",
      ]);
    if (mode === "pro" && b.role !== "async")
      rows.push(["Units running", String(r.units)]);
    rows.push(["Response time", `${Math.round(r.latency)} ms`]);
    if (r.dropped > 0)
      rows.push(["Failing", `${fmtN(r.dropped)} req/s`, "err"]);
    if (r.backlog > 0)
      rows.push(["Piling up", `${fmtN(r.backlog)} jobs/s`, "warn"]);
    if (r.waiting > 0)
      rows.push(["Held in line", `${fmtN(r.waiting)} req/s`, "warn"]);
    rows.push(["Cost", `${money(r.cost)}/month`]);
  }
  return (
    <div className="stats">
      {rows.map(([l, v, tone]) => (
        <div key={l} className={`stat${tone ? ` s-${tone}` : ""}`}>
          <div className="stat-v">{v}</div>
          <div className="stat-l">{l}</div>
        </div>
      ))}
    </div>
  );
}

function EdgeInspector({
  e,
  design,
  sim,
  mode,
  edit,
  remove,
  select,
}: EditorProps & { e: DEdge }) {
  const from = design.nodes.find((n) => n.id === e.from)!;
  const to = design.nodes.find((n) => n.id === e.to)!;
  const fromAsync = blockOf(from.type).role === "async";
  const isAsync = edgeAsync(design, e);
  const set = (patch: Partial<DEdge>, merge = false) =>
    edit((d) => patchEdge(d, e.id, patch), merge);
  return (
    <div className="inspector">
      <div className="insp-kind">Connection</div>
      <h3 className="edge-title">
        <button
          className="link-btn"
          onClick={() => select({ kind: "node", id: from.id })}
        >
          {nodeLabel(from)}
        </button>{" "}
        →{" "}
        <button
          className="link-btn"
          onClick={() => select({ kind: "node", id: to.id })}
        >
          {nodeLabel(to)}
        </button>
      </h3>
      <label className="field">
        <span>Calls per request</span>
        <Num
          value={e.share}
          min={0}
          step={0.05}
          onChange={(v) => set({ share: v })}
        />
      </label>
      <p className="muted small">
        For every request {nodeLabel(from)} handles, how many go to{" "}
        {nodeLabel(to)}. 1 = every request, 0.3 = 30% of them, 3 = three calls
        each. Use it to split traffic (for example 0.7 to the API and 0.3 to
        static files).
      </p>
      {fromAsync ? (
        <p className="small">
          ⇢ Always asynchronous: messages leave a{" "}
          {blockOf(from.type).name.toLowerCase()} and are processed later, so
          users never wait for {nodeLabel(to)}.
        </p>
      ) : (
        <label className="chk">
          <input
            type="checkbox"
            checked={isAsync}
            onChange={(ev) => set({ async: ev.target.checked })}
          />{" "}
          Asynchronous: {nodeLabel(from)} does not wait for the answer
        </label>
      )}
      <div className="stats edge-stats">
        <div className="stat">
          <div className="stat-v">{fmtN(edgeRate(design, sim, e))}/s</div>
          <div className="stat-l">at peak</div>
        </div>
        {mode === "pro" && (
          <div className="stat">
            <div className="stat-v">{isAsync ? "no" : "yes"}</div>
            <div className="stat-l">counts toward user latency</div>
          </div>
        )}
      </div>
      <div className="row-btns">
        <button
          onClick={() =>
            edit((d) => ({
              ...d,
              edges: d.edges.map((x) =>
                x.id === e.id
                  ? { ...x, from: x.to, to: x.from, id: `e-${x.to}-${x.from}` }
                  : x,
              ),
            }))
          }
        >
          ⇄ Reverse
        </button>
        <button
          className="danger"
          onClick={() => remove({ kind: "edge", id: e.id })}
        >
          🗑 Delete connection
        </button>
      </div>
    </div>
  );
}

function About({
  template,
  why,
}: {
  template?: Template;
  why: string[] | null;
}) {
  return (
    <div className="about">
      {why && (
        <section>
          <h4>Why this design (from the guide)</h4>
          <ol className="why-list">
            {why.map((w, k) => (
              <li key={k}>{w}</li>
            ))}
          </ol>
        </section>
      )}
      {template ? (
        <>
          <h3>
            {template.icon} {template.name}
          </h3>
          <div className="tpl-chips">
            <span className="chip">{template.sector}</span>
            <span className={`chip lvl-${template.level.toLowerCase()}`}>
              {template.level}
            </span>
          </div>
          <p className="small-p">{template.summary}</p>
          {DESIGN_QUESTIONS.filter((q) => q.template === template.id).map((q) => (
            <a key={q.id} className="btn iv-link" href={`#/interview/q/${q.id}`}>
              🎤 Interview walkthrough: {q.title}
            </a>
          ))}
          <h4>How it works</h4>
          {template.story.map((s, k) => (
            <p key={k} className="story">
              {s}
            </p>
          ))}
          <h4>Key decisions</h4>
          <ul>
            {template.decisions.map((s, k) => (
              <li key={k}>{s}</li>
            ))}
          </ul>
          <h4>Sources</h4>
          <ul className="sources">
            {template.sources.map(([t, u]) => (
              <li key={u}>
                <a href={u} target="_blank" rel="noreferrer">
                  {t}
                </a>
              </li>
            ))}
          </ul>
          <p className="muted small">
            Simplified for learning: real systems have many more services,
            regions and safeguards.
          </p>
        </>
      ) : (
        !why && (
          <>
            <h3>Your own design</h3>
            <ol className="why-list">
              <li>Add Users. They are where traffic starts.</li>
              <li>
                Add what users reach first: DNS, a CDN, a load balancer or an
                API gateway.
              </li>
              <li>
                Add the code (App servers) and the data (database, cache,
                storage).
              </li>
              <li>
                Connect them in the order a request travels. Use the + handle or
                “Usually comes next”.
              </li>
              <li>
                Set the traffic below, then read the advice and press “Watch it
                run”.
              </li>
            </ol>
          </>
        )
      )}
    </div>
  );
}

/* ---------------- results, traffic, deploy ---------------- */

function Summary({ r, mode }: { r: SimResult; mode: Mode }) {
  const over = Object.values(r.nodes).filter((n) => n.status === "over").length;
  const busy = Object.values(r.nodes).filter(
    (n) => n.status === "warn" || n.backlog > 0,
  ).length;
  const verdict =
    r.errorRate > 0.01
      ? {
          cls: "bad",
          text: `⛔ At this traffic about ${pct(r.errorRate)} of user requests fail. Look at the red blocks.`,
        }
      : over
        ? {
            cls: "warn",
            text: "⚠️ Users are fine, but a background part is overloaded and work piles up.",
          }
        : r.queueWait > 0
          ? { cls: "warn", text: `⏳ No requests fail because the waiting room holds back the rush, but people wait about ${fmtWait(r.queueWait)} in line.` }
          : busy
            ? { cls: "warn", text: "⚠️ It works, but some parts are close to their limit." }
            : { cls: "good", text: "✅ Handles this traffic comfortably." };
  return (
    <div className="summary-box">
      <div className={`verdict ${verdict.cls}`}>{verdict.text}</div>
      <div className="stats">
        <div className="stat">
          <div className="stat-v">{fmtN(r.peakRps)}/s</div>
          <div className="stat-l">requests at peak</div>
        </div>
        {mode === "pro" && (
          <div className="stat">
            <div className="stat-v">{fmtN(r.avgRps)}/s</div>
            <div className="stat-l">average</div>
          </div>
        )}
        <div className={`stat${r.userLatency > 1000 ? " s-warn" : ""}`}>
          <div className="stat-v">{Math.round(r.userLatency)} ms</div>
          <div className="stat-l">response time</div>
        </div>
        <div className={`stat${r.errorRate > 0.01 ? " s-err" : ""}`}>
          <div className="stat-v">{(r.errorRate * 100).toFixed(1)}%</div>
          <div className="stat-l">requests failing</div>
        </div>
        {r.queueWait > 0 && (
          <div className="stat s-warn">
            <div className="stat-v">{fmtWait(r.queueWait)}</div>
            <div className="stat-l">average wait in line</div>
          </div>
        )}
        <div className="stat">
          <div className="stat-v">{money(r.monthlyCost)}</div>
          <div className="stat-l">per month (estimate)</div>
        </div>
      </div>
    </div>
  );
}

function Results({
  design,
  sim,
  mode,
  select,
  edit,
}: {
  design: Design;
  sim: SimResult;
  mode: Mode;
  select: (id: string) => void;
  edit: Edit;
}) {
  const ICONS = { err: "⛔", warn: "⚠️", tip: "💡" };
  const rows = sim.order
    .map((id) => design.nodes.find((n) => n.id === id)!)
    .filter((n) => n && blockOf(n.type).role !== "passive");
  return (
    <section className="panel results">
      <h4>Results at the busiest moment</h4>
      <Summary r={sim} mode={mode} />
      <h4 className="mt">
        Advice{" "}
        {sim.advice.length > 0 && (
          <span className="muted">· {sim.advice.length}</span>
        )}
      </h4>
      {sim.advice.length ? (
        <ul className="advice">
          {sim.advice.map((a, k) => (
            <li key={k} className={`adv-${a.level}`}>
              <span className="adv-icon">{ICONS[a.level]}</span>
              <span className="adv-text">{a.text}</span>
              <span className="adv-btns">
                {a.node && (
                  <button onClick={() => select(a.node!)}>Show</button>
                )}
                {a.fix && (
                  <button className="fix" onClick={() => edit(a.fix!.apply)}>
                    🔧 {a.fix.label}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">
          No problems found at this traffic. Try more users or a bigger rush.
        </div>
      )}
      {mode === "pro" && rows.length > 0 && (
        <>
          <h4 className="mt">Every block</h4>
          <div className="table-wrap tall">
            <table className="node-table">
              <thead>
                <tr>
                  <th>Block</th>
                  <th>Service</th>
                  <th>Load/s</th>
                  <th>Capacity/s</th>
                  <th>Busy</th>
                  <th>Units</th>
                  <th>Latency</th>
                  <th>$/month</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((n) => {
                  const r = sim.nodes[n.id];
                  const b = blockOf(n.type);
                  const o = optionOf(n.type, n.option);
                  return (
                    <tr
                      key={n.id}
                      className={`row-${r.status}${r.backlog > 0 ? " row-warn" : ""}`}
                      onClick={() => select(n.id)}
                    >
                      <td>
                        {ICON[b.kind]} {nodeLabel(n)}
                      </td>
                      <td className="small">
                        {b.role === "source"
                          ? ""
                          : o.name.replace(/\s*\(.*\)$/, "")}
                      </td>
                      <td>{fmtN(r.load)}</td>
                      <td>{b.role === "source" ? "" : fmtN(r.capacity)}</td>
                      <td>
                        {Number.isFinite(r.capacity) && b.role !== "source"
                          ? pct(r.util)
                          : ""}
                      </td>
                      <td>
                        {b.role === "source" || o.serverless ? "" : r.units}
                      </td>
                      <td>
                        {b.role === "source"
                          ? ""
                          : `${Math.round(r.latency)} ms`}
                      </td>
                      <td>{b.role === "source" ? "" : money(r.cost)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

const DAU_PRESETS = [1000, 10000, 100000, 1000000, 10000000, 100000000];
const RUSHES: [number, string][] = [
  [1, "Normal day"],
  [3, "Festival sale ×3"],
  [8, "Big sale ×8"],
  [15, "Tatkal opening ×15"],
  [30, "Goes viral ×30"],
];

function TrafficPanel({
  t,
  r,
  mode,
  edit,
}: {
  t: Traffic;
  r: SimResult;
  mode: Mode;
  edit: Edit;
}) {
  const set = (p: Partial<Traffic>, merge = false) =>
    edit((d) => ({ ...d, traffic: { ...d.traffic, ...p } }), merge);
  return (
    <section className="panel traffic">
      <h4>Traffic: how many users?</h4>
      <label className="field">
        <span>People using it per day</span>
        <Num
          value={t.dau}
          min={1}
          step={1000}
          onChange={(v) => set({ dau: v }, true)}
        />
      </label>
      <div className="preset-row">
        {DAU_PRESETS.map((v) => (
          <button
            key={v}
            className={t.dau === v ? "on" : ""}
            onClick={() => set({ dau: v })}
          >
            {fmtN(v)}
          </button>
        ))}
      </div>
      <label className="field">
        <span>Requests per person per day</span>
        <Num
          value={t.rpu}
          min={0.1}
          step={1}
          onChange={(v) => set({ rpu: v }, true)}
        />
      </label>
      {mode === "beginner" && (
        <p className="muted small">
          Page loads, API calls, messages, video chunks. A bank app makes about
          5–10 a day, a social app 100 or more, a video player one every few
          seconds.
        </p>
      )}
      <label className="field">
        <span>Busiest hour compared with the average</span>
        <select
          value={String(t.peak)}
          onChange={(e) => set({ peak: Number(e.target.value) })}
        >
          {[1, 1.5, 2, 3, 5]
            .concat([1, 1.5, 2, 3, 5].includes(t.peak) ? [] : [t.peak])
            .map((v) => (
              <option key={v} value={v}>
                {v === 1
                  ? "Flat all day (×1)"
                  : v <= 1.5
                    ? `Fairly steady (×${v})`
                    : v <= 3
                      ? `Busy evenings or office hours (×${v})`
                      : `Very peaky (×${v})`}
              </option>
            ))}
        </select>
      </label>
      <div className="field">
        <span>Special event</span>
        <div className="preset-row">
          {RUSHES.map(([v, l]) => (
            <button
              key={v}
              className={t.spike === v ? "on" : ""}
              onClick={() => set({ spike: v })}
            >
              {l}
            </button>
          ))}
        </div>
        {mode === "pro" && (
          <Num
            value={t.spike}
            min={1}
            step={1}
            onChange={(v) => set({ spike: v }, true)}
          />
        )}
      </div>
      <div className="traffic-result">
        = <b>{fmtN(r.peakRps)}</b> requests per second at the busiest moment
        <span className="muted">
          {" "}
          ({fmtN(t.dau)} × {t.rpu} ÷ 86,400 s × {t.peak}
          {t.spike > 1 ? ` × ${t.spike}` : ""})
        </span>
      </div>
      <p className="muted small">
        Raise the numbers until something turns red, then fix it with the
        advice. Waiting-room estimates assume a rush lasts {RUSH_MINUTES}{" "}
        minutes.
      </p>
    </section>
  );
}

function DeployPlan({ design }: { design: Design }) {
  const plan = useMemo(() => deployPlan(design), [design]);
  if (!design.nodes.length) return null;
  return (
    <section className="learn deploy">
      <h3>🚀 How to deploy this design on AWS</h3>
      <p className="muted small">
        Generated from the blocks in your design, in the order you would build
        them.
      </p>
      <ol className="deploy-phases">
        {plan.map((ph) => (
          <li key={ph.title}>
            <b>{ph.title}</b>
            <ul>
              {ph.steps.map((s, k) => (
                <li key={k}>{s}</li>
              ))}
            </ul>
            {ph.code && <pre className="code">{ph.code}</pre>}
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------------- watch it run ---------------- */

function Watch({
  design,
  sim,
  template,
}: {
  design: Design;
  sim: SimResult;
  template?: Template;
}) {
  const options = useMemo(() => {
    const list: {
      name: string;
      hint: string;
      missing?: string[];
      make: () => Trace;
    }[] = [
      {
        name: "📊 All traffic at peak",
        hint: "Load on every connection, layer by layer, and what overloads.",
        make: () => overviewTrace(design, sim),
      },
      {
        name: "🔎 Follow one request",
        hint: "One request through your design, explaining each block it meets.",
        make: () =>
          journeyTrace(
            design,
            sim,
            "Follow one request",
            autoJourney(design, sim),
          ),
      },
    ];
    for (const j of template?.journeys ?? []) {
      const missing = missingFor(design, j);
      list.push({
        name: `▶ ${j.name}`,
        hint: `From the ${template!.name} example.`,
        missing,
        make: () => journeyTrace(design, sim, j.name, j.steps),
      });
    }
    const dj = deployJourney(design);
    if (dj && !template?.journeys.some((j) => /deploy/i.test(j.name)))
      list.push({
        name: "🚀 Deploy a new version",
        hint: "How a change gets from git push to production.",
        make: () => journeyTrace(design, sim, "Deploy a new version", dj),
      });
    return list;
  }, [design, sim, template]);
  const [active, setActive] = useState(0);
  const [trace, setTrace] = useState<Trace | null>(null);
  const player = usePlayer(trace);

  useEffect(() => {
    const o = options[active] ?? options[0];
    setTrace(o.make());
  }, [options, active]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space") {
        e.preventDefault();
        player.toggle();
      } else if (e.key === "ArrowRight") player.fwd();
      else if (e.key === "ArrowLeft") player.back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [player]);

  const live = useMemo(() => snapshotOf(design, sim), [design, sim]);
  const ended = player.atEnd && !player.playing;
  const step = trace && player.i >= 0 && !ended ? trace.steps[player.i] : null;
  const snap: Snapshot = trace ? snapshotAt(trace, player.i, player.p) : live;
  let prev: Snapshot | null = null;
  if (trace && player.i >= 0) {
    const s = trace.steps[player.i];
    if (s && player.p >= applyAt(s))
      prev = player.i > 0 ? trace.steps[player.i - 1].snap : trace.initial;
  }

  return (
    <div className="stage studio-stage">
      <div className="stage-main">
        <div className="diagram-card">
          <Diagram snap={snap} step={step} p={player.p} />
        </div>
        <PlayerBar trace={trace} player={player} live={ended} />
        <Caption trace={trace} i={player.i} />
        {snap.panels.length > 1 && (
          <div className="watch-panels">
            <Panels
              snap={{ ...snap, panels: snap.panels.slice(1) }}
              prev={prev ? { ...prev, panels: prev.panels.slice(1) } : null}
              now={Date.now()}
            />
          </div>
        )}
      </div>
      <aside className="side studio-side">
        <section className="panel">
          <h4>What to play</h4>
          <div className="journeys">
            {options.map((o, k) => (
              <button
                key={o.name}
                className={`journey${k === active ? " on" : ""}`}
                onClick={() =>
                  k === active && trace ? player.restart() : setActive(k)
                }
                title={
                  o.missing?.length
                    ? `Some steps are skipped: this design no longer has ${o.missing.join(", ")}`
                    : o.hint
                }
              >
                <span>{o.name}</span>
                <span className="muted small">
                  {o.missing?.length
                    ? `Partly: ${o.missing.length} block${o.missing.length > 1 ? "s" : ""} removed`
                    : o.hint}
                </span>
              </button>
            ))}
          </div>
        </section>
        <section className="panel">
          <h4>
            Timeline {trace && <span className="muted">· {trace.label}</span>}
          </h4>
          <Timeline trace={trace} player={player} />
        </section>
      </aside>
    </div>
  );
}

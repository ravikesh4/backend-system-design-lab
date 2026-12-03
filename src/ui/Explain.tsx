import type { Lab, NodeDef, Snapshot } from '../engine/types';
import { COMPONENTS } from '../labs/explain/components';
import { QAList } from './QA';

/** Text for one diagram node: the lab-specific role if there is one, else the generic description of its kind. */
export function describeNode(lab: Lab, node: NodeDef): { title: string; kind: string; role?: string; text: string } {
  const c = COMPONENTS[node.kind];
  return { title: node.label, kind: c?.name ?? node.kind, role: lab.explain?.parts?.[node.id], text: c?.text ?? '' };
}

/** Groups nodes for the Components list: nodes with a lab-specific role are listed one by one, the rest once per kind. */
function componentRows(lab: Lab, nodes: NodeDef[]) {
  const rows: { key: string; names: string; kind: string; text: string }[] = [];
  const byKind = new Map<string, NodeDef[]>();
  for (const nd of nodes) {
    const role = lab.explain?.parts?.[nd.id];
    if (role) rows.push({ key: nd.id, names: nd.label, kind: COMPONENTS[nd.kind]?.name ?? nd.kind, text: role });
    else byKind.set(nd.kind, [...(byKind.get(nd.kind) ?? []), nd]);
  }
  for (const [kind, group] of byKind)
    rows.push({ key: kind, names: group.map((g) => g.label).join(', '), kind: COMPONENTS[kind]?.name ?? kind, text: COMPONENTS[kind]?.text ?? '' });
  return rows;
}

export function Explanation({ lab, snap }: { lab: Lab; snap: Snapshot }) {
  const ex = lab.explain;
  return (
    <section className="learn" id="explain">
      <h3>📖 How it works: {lab.title}</h3>
      {ex && <p className="ex-what">{ex.what}</p>}
      <div className="ex-grid">
        <div className="ex-main">
          {ex && (
            <>
              <h4>Step by step</h4>
              <ol className="ex-steps">
                {ex.how.map((s, k) => (
                  <li key={k}>{s}</li>
                ))}
              </ol>
            </>
          )}
          <h4>📘 What to notice in this lab</h4>
          <ul>
            {lab.learn.map((l, k) => (
              <li key={k}>{l}</li>
            ))}
          </ul>
          {ex && (
            <>
              <h4>⚠️ Common mistakes</h4>
              <ul>
                {ex.mistakes.map((m, k) => (
                  <li key={k}>{m}</li>
                ))}
              </ul>
            </>
          )}
        </div>
        <div className="ex-side">
          <div className="ex-card">
            <h4>🧩 Components in this diagram</h4>
            <dl>
              {componentRows(lab, snap.nodeDefs).map((r) => (
                <div key={r.key} className="ex-def">
                  <dt>
                    {r.names} <span className="muted">· {r.kind}</span>
                  </dt>
                  <dd>{r.text}</dd>
                </div>
              ))}
            </dl>
          </div>
          {ex && (
            <>
              <div className="ex-card">
                <h4>📚 Key terms</h4>
                <dl>
                  {Object.entries(ex.terms).map(([term, def]) => (
                    <div key={term} className="ex-def">
                      <dt>{term}</dt>
                      <dd>{def}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="ex-card">
                <h4>🌍 In real systems</h4>
                <ul>
                  {ex.real.map((r, k) => (
                    <li key={k}>{r}</li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>
      </div>
      {ex?.interview && <QAList items={ex.interview} id="interview" />}
    </section>
  );
}

/** Small card shown over the diagram when a node is clicked. */
export function NodeInfo({ lab, node, onClose }: { lab: Lab; node: NodeDef; onClose: () => void }) {
  const d = describeNode(lab, node);
  return (
    <div className="node-info" role="dialog" aria-label={`About ${d.title}`}>
      <div className="ni-head">
        <b>{d.title}</b>
        <span className="muted"> · {d.kind}</span>
        <button className="ni-close" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      {d.role && <p className="ni-role">In this lab: {d.role}</p>}
      <p>{d.text}</p>
    </div>
  );
}

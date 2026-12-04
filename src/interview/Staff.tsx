import { ADRS, DESIGN_REVIEW_CHECKLIST, DOC_EXAMPLE, DOC_REVIEWS, DOC_TEMPLATE, LEGACY_MOVES, LEGACY_PLAN, LEVEL_TABLE, STAFF_QA } from '../staff/data';
import { QAList } from '../ui/QA';
import { Page } from './Hub';
import { labRef } from './QuestionPages';

const reviewState = (id: string): { revealed?: boolean; caught?: number[] } => {
  try {
    return JSON.parse(localStorage.getItem(`api-review-${id}`) ?? '{}');
  } catch {
    return {};
  }
};

/** #/interview/staff: design docs, decision records, legacy systems and staff-level expectations. */
export function StaffPage() {
  return (
    <Page crumb="Senior and staff skills" title="🧭 Senior and staff skills" summary="Past senior level, interviews and promotions look less at whether you can design a system and more at whether you can pick the right problem, write it down so others can decide, change old systems safely, and bring several teams along. This page covers the written artifacts and habits behind that.">
      <nav className="staff-toc">
        {[
          ['levels', 'What changes at staff'],
          ['doc', 'Design docs'],
          ['reviews', 'Review a doc'],
          ['adr', 'Decision records'],
          ['legacy', 'Evolving legacy systems'],
          ['checklist', 'Design review checklist'],
          ['qa', 'Interview questions'],
        ].map(([id, name]) => (
          <a key={id} className="chip" href="#/interview/staff" onClick={(e) => (e.preventDefault(), document.getElementById(`staff-${id}`)?.scrollIntoView({ behavior: 'smooth' }))}>
            {name}
          </a>
        ))}
      </nav>
      <section className="learn" id="staff-levels">
        <h3>What changes from senior to staff</h3>
        <div className="table-wrap open">
        <table className="alt-table sheet">
          <thead>
            <tr>
              <th>Area</th>
              <th>Senior</th>
              <th>Staff</th>
            </tr>
          </thead>
          <tbody>
            {LEVEL_TABLE.map((r) => (
              <tr key={r.area}>
                <td>
                  <b>{r.area}</b>
                </td>
                <td>{r.senior}</td>
                <td>{r.staff}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <p className="muted small">Each company writes its own ladder; these are the common themes. In interviews they show up as behavioural questions ("tell me about a time…") and as how you run a design round: you ask about the problem before the architecture.</p>
      </section>
      <section className="learn" id="staff-doc">
        <h3>Design docs: the sections and what reviewers ask</h3>
        <div className="table-wrap open">
        <table className="alt-table sheet">
          <thead>
            <tr>
              <th>Section</th>
              <th>What to write</th>
              <th>What a reviewer asks</th>
            </tr>
          </thead>
          <tbody>
            {DOC_TEMPLATE.map((r) => (
              <tr key={r.name}>
                <td>
                  <b>{r.name}</b>
                </td>
                <td>{r.write}</td>
                <td className="muted">{r.reviewerAsks}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <details className="hint staff-example">
          <summary>Read a complete example: {DOC_EXAMPLE.title}</summary>
          <div className="doc-example">
            <h4>{DOC_EXAMPLE.title}</h4>
            <p className="muted small">{DOC_EXAMPLE.meta}</p>
            {DOC_EXAMPLE.sections.map((sec) => (
              <div key={sec.h}>
                <h5>{sec.h}</h5>
                {sec.p.length === 1 ? (
                  <p>{sec.p[0]}</p>
                ) : (
                  <ul>
                    {sec.p.map((x, k) => (
                      <li key={k}>{x}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </details>
        <p className="muted small">The example uses the outbox pattern from the change data capture lab. Length matters less than clarity: two pages that answer the reviewer questions beat twenty that do not.</p>
      </section>
      <section className="learn" id="staff-reviews">
        <h3>Practise: review a flawed doc</h3>
        <div className="tpl-grid">
          {DOC_REVIEWS.map((r) => {
            const st = reviewState(r.id);
            return (
              <a key={r.id} className="tpl-card q-card" href={`#/interview/doc/${r.id}`}>
                <div className="tpl-title">
                  {r.icon} {r.title}
                </div>
                <div className="tpl-chips">
                  <span className={`chip lvl-${r.level.toLowerCase()}`}>{r.level}</span>
                  <span className="chip">{r.issues.length} problems</span>
                  {st.revealed && (
                    <span className="chip">
                      ✔ caught {st.caught?.length ?? 0}/{r.issues.length}
                    </span>
                  )}
                </div>
                <div className="tpl-sum">{r.context}</div>
                <span className="tpl-go">Review it →</span>
              </a>
            );
          })}
        </div>
      </section>
      <section className="learn" id="staff-adr">
        <h3>Architecture decision records (ADRs)</h3>
        <p>An ADR records one significant decision in a page: the context, the decision, the alternatives and the consequences. They live in the repository (docs/adr/0007-orders-database.md), are numbered, and are never edited after acceptance; a later ADR supersedes an earlier one. A year later they answer "why is it like this?" without an archaeology project.</p>
        <div className="adr-grid">
          {ADRS.map((a) => (
            <article key={a.id} className="adr">
              <div className="adr-head">
                <b>
                  {a.id}: {a.title}
                </b>
                <span className="chip">{a.status}</span>
              </div>
              <h5>Context</h5>
              <p>{a.context}</p>
              <h5>Decision</h5>
              <p>{a.decision}</p>
              <h5>Alternatives considered</h5>
              <ul>
                {a.alternatives.map((x, k) => (
                  <li key={k}>{x}</li>
                ))}
              </ul>
              <h5>Consequences</h5>
              <ul>
                {a.consequences.map((x, k) => (
                  <li key={k}>{x}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>
      <section className="learn" id="staff-legacy">
        <h3>Evolving legacy systems</h3>
        <div className="table-wrap open">
        <table className="alt-table sheet">
          <thead>
            <tr>
              <th>Technique</th>
              <th>Use it when</th>
              <th>How</th>
            </tr>
          </thead>
          <tbody>
            {LEGACY_MOVES.map((m) => (
              <tr key={m.name}>
                <td>
                  <b>{m.name}</b>
                  <div className="concept-labs">
                    {m.labs
                      .map(labRef)
                      .filter((r): r is { href: string; title: string } => !!r)
                      .map((r) => (
                        <a key={r.href} className="chip" href={r.href}>
                          {r.title}
                        </a>
                      ))}
                  </div>
                </td>
                <td>{m.when}</td>
                <td>{m.how}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <h4>A first year with a legacy monolith</h4>
        <div className="fw-grid">
          {LEGACY_PLAN.map((p) => (
            <div key={p.phase}>
              <h4>{p.phase}</h4>
              <ul>
                {p.items.map((x, k) => (
                  <li key={k}>{x}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
      <section className="learn" id="staff-checklist">
        <h3>Design review checklist</h3>
        <div className="fw-grid">
          {DESIGN_REVIEW_CHECKLIST.map((g) => (
            <div key={g.area}>
              <h4>{g.area}</h4>
              <ul>
                {g.items.map((x, k) => (
                  <li key={k}>{x}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
      <div id="staff-qa">
        <QAList items={STAFF_QA} title="🎤 Senior and staff interview questions" />
      </div>
    </Page>
  );
}

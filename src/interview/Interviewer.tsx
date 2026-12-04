import { useEffect, useState } from 'react';
import type { DesignQuestion } from './questions';
import { compareAnswer, offlineFollowUp, offlineReview, referenceFor, type FollowUp, type OfflineReview } from './review';

const URL_KEY = 'bl-ai-url';
type Status = { state: 'idle' | 'checking' | 'online' | 'down' | 'no-provider'; provider?: string; model?: string | null };
const SEEN_KEY = 'bl-ai-connected';
interface Turn {
  role: 'interviewer' | 'candidate';
  text: string;
  step: string;
  /** Offline mode: the model answer to compare the candidate's reply with. */
  model?: FollowUp;
}
interface AiGrade {
  rubric: { area: string; score: number; comment: string }[];
  strengths: string[];
  gaps: string[];
  next: string;
}

async function call<T>(base: string, path: string, body?: object, ms = 60000): Promise<T> {
  const res = await fetch(base.replace(/\/$/, '') + path, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(ms),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data as T;
}

/** Mock interviewer on the practice page: an AI through the local server, or the offline reviewer. */
export function Interviewer({ q, notes, phases, current }: { q: DesignQuestion; notes: Record<string, string>; phases: { id: string; name: string }[]; current: string }) {
  const [url, setUrl] = useState(() => localStorage.getItem(URL_KEY) ?? 'http://localhost:8787');
  const [status, setStatus] = useState<Status>({ state: localStorage.getItem(SEEN_KEY) ? 'checking' : 'idle' });
  const [useAi, setUseAi] = useState(true);
  const [step, setStep] = useState(current);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [aiGrade, setAiGrade] = useState<AiGrade | null>(null);
  const [offline, setOffline] = useState<OfflineReview | null>(null);
  const ai = useAi && status.state === 'online';
  const question = { title: q.title, prompt: q.prompt, reference: referenceFor(q) };

  const check = async (base = url) => {
    setStatus({ state: 'checking' });
    try {
      const h = await call<{ ok: boolean; provider: string; model: string | null }>(base, '/health', undefined, 2500);
      setStatus({ state: h.ok ? 'online' : 'no-provider', provider: h.provider, model: h.model });
      if (h.ok) localStorage.setItem(SEEN_KEY, '1');
    } catch {
      setStatus({ state: 'down' });
    }
  };
  // Only look for the server automatically once it has been found before, so visitors without one
  // do not get a failed request on every page.
  useEffect(() => {
    if (localStorage.getItem(SEEN_KEY)) void check();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => setStep(current), [current]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(`${e instanceof Error ? e.message : String(e)} You can switch to the offline reviewer.`);
    } finally {
      setBusy(false);
    }
  };
  const history = (s: string, extra: Turn[] = []) => [...turns, ...extra].filter((t) => t.step === s).map(({ role, text }) => ({ role, text }));

  const ask = () =>
    run(async () => {
      if (ai) {
        const r = await call<{ text: string }>(url, '/interview/turn', { question, notes, step, history: history(step) });
        setTurns((t) => [...t, { role: 'interviewer', text: r.text, step }]);
      } else {
        const asked = turns.filter((t) => t.role === 'interviewer').map((t) => t.model?.q ?? t.text);
        const f = offlineFollowUp(q, notes, step, asked);
        setTurns((t) => [...t, { role: 'interviewer', text: f.q, step, model: f }]);
      }
    });
  const reply = () =>
    run(async () => {
      const text = answer.trim();
      if (!text) return;
      const mine: Turn = { role: 'candidate', text, step };
      setAnswer('');
      if (ai) {
        setTurns((t) => [...t, mine]);
        const r = await call<{ text: string }>(url, '/interview/turn', { question, notes, step, history: history(step, [mine]) });
        setTurns((t) => [...t, { role: 'interviewer', text: r.text, step }]);
        return;
      }
      const last = [...turns].reverse().find((t) => t.role === 'interviewer' && t.step === step && t.model);
      const fb = last?.model ? compareAnswer(text, last.model.a) : null;
      const feedback = !last?.model ? 'Ask a follow-up first.' : last.model.generic ? `Compare with the reference: ${last.model.a}` : fb && fb.missing.length === 0 ? `You covered the main points (${fb.covered.join(', ') || 'the idea'}). Reference answer: ${last.model.a}` : `${fb && fb.covered.length ? `You mentioned ${fb.covered.join(', ')}. ` : ''}${fb && fb.missing.length ? `Not mentioned yet: ${fb.missing.join(', ')}. ` : ''}Reference answer: ${last.model.a}`;
      setTurns((t) => [...t, mine, { role: 'interviewer', text: feedback, step }]);
    });
  const grade = () =>
    run(async () => {
      setAiGrade(null);
      setOffline(null);
      if (ai) setAiGrade(await call<AiGrade>(url, '/interview/grade', { question, notes }, 90000));
      else setOffline(offlineReview(q, notes));
    });

  const stepName = (id: string) => phases.find((p) => p.id === id)?.name ?? id;
  const shown = turns.filter((t) => t.step === step);
  return (
    <section className="learn" id="interviewer">
      <div className="bx-bar">
        <h3>🎙 Mock interviewer</h3>
        <div className="ai-status">
          {status.state === 'checking' && <span className="muted small">checking the local AI server…</span>}
          {status.state === 'online' && (
            <span className="chip ok-chip">
              AI: {status.provider}
              {status.model ? ` · ${status.model}` : ''}
            </span>
          )}
          {status.state === 'idle' && (
            <>
              <span className="chip">offline reviewer</span>
              <button onClick={() => check()}>Connect to a local AI server</button>
            </>
          )}
          {status.state === 'down' && (
            <>
              <span className="chip">offline reviewer (no AI server at {url})</span>
              <button onClick={() => check()}>Try again</button>
            </>
          )}
          {status.state === 'no-provider' && <span className="chip">server running, no AI key set: offline reviewer</span>}
          {status.state === 'online' && (
            <label className="small">
              <input type="checkbox" checked={!useAi} onChange={(e) => setUseAi(!e.target.checked)} /> use the offline reviewer
            </label>
          )}
        </div>
      </div>
      <p className="muted small">
        {ai
          ? 'Your notes and answers go to your local server and from there to the AI provider you configured. The interviewer asks one follow-up at a time and does not give the answer.'
          : 'No AI involved: the reviewer checks which concepts from the reference answer your notes mention, picks follow-up questions about the gaps, and compares your answers with the model answers. Nothing leaves the browser.'}
      </p>
      <div className="ai-row">
        <label className="small">
          Step{' '}
          <select value={step} onChange={(e) => setStep(e.target.value)}>
            {phases.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <button className="primary" onClick={ask} disabled={busy}>
          {busy ? 'Thinking…' : '❓ Ask me a follow-up'}
        </button>
        <button onClick={grade} disabled={busy}>
          📊 {ai ? 'Grade my notes (AI)' : 'Review my notes'}
        </button>
      </div>
      {error && <div className="bx-error">{error}</div>}
      {shown.length > 0 && (
        <div className="chat">
          {shown.map((t, k) => (
            <div key={k} className={`chat-msg ${t.role}`}>
              <b>{t.role === 'interviewer' ? 'Interviewer' : 'You'}</b>
              <p>{t.text}</p>
            </div>
          ))}
          <div className="chat-reply">
            <textarea className="notes-box" rows={3} value={answer} placeholder="Answer out loud first, then type the key points…" onChange={(e) => setAnswer(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.metaKey || e.ctrlKey) && reply()} />
            <button onClick={reply} disabled={busy || !answer.trim()}>
              Send answer
            </button>
          </div>
        </div>
      )}
      {aiGrade && (
        <div className="grade">
          <h4>AI grade</h4>
          <div className="grade-grid">
            {aiGrade.rubric.map((r) => (
              <div key={r.area} className={`grade-cell s${r.score}`}>
                <b>
                  {r.area}: {r.score}/4
                </b>
                <span>{r.comment}</span>
              </div>
            ))}
          </div>
          <div className="fw-grid">
            <div>
              <h4>Strengths</h4>
              <ul>{aiGrade.strengths.map((x, k) => <li key={k}>{x}</li>)}</ul>
            </div>
            <div>
              <h4>Gaps</h4>
              <ul>{aiGrade.gaps.map((x, k) => <li key={k}>{x}</li>)}</ul>
            </div>
          </div>
          {aiGrade.next && (
            <p>
              <b>Practise next:</b> {aiGrade.next}
            </p>
          )}
          <p className="muted small">An AI grade is a second opinion, not a verdict. Compare it with the reference answer and the rubric below.</p>
        </div>
      )}
      {offline && (
        <div className="grade">
          <h4>Offline review · {Math.round(offline.overall * 100)}% of reference concepts covered</h4>
          <div className="grade-grid">
            {offline.rubric.map((r) => (
              <div key={r.area} className={`grade-cell s${r.score}`}>
                <b>
                  {r.area}: {r.score}/4
                </b>
                <span>{r.why}</span>
              </div>
            ))}
          </div>
          <table className="alt-table review-table">
            <thead>
              <tr>
                <th>Step</th>
                <th>Covered</th>
                <th>Not mentioned</th>
                <th>Tips</th>
              </tr>
            </thead>
            <tbody>
              {offline.steps.map((s) => (
                <tr key={s.step}>
                  <td>
                    <b>{stepName(s.step)}</b>
                    <div className="muted small">{Math.round(s.score * 100)}%</div>
                  </td>
                  <td className="ok-text">{[...s.covered, ...s.elsewhere.map((x) => `${x} (in another step)`)].join(', ') || '—'}</td>
                  <td className="bad-text">{s.missing.join(', ') || '—'}</td>
                  <td>{s.tips.join(' ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {offline.followUps.length > 0 && (
            <>
              <h4>Questions an interviewer would likely ask you next</h4>
              <ul>
                {offline.followUps.map((f, k) => (
                  <li key={k}>{f.q}</li>
                ))}
              </ul>
            </>
          )}
          <p className="muted small">This review counts concepts, not quality: mentioning "cache" is not the same as using it well. Use it to find gaps, then compare with the reference.</p>
        </div>
      )}
      <details className="hint">
        <summary>Run the AI interviewer locally</summary>
        <p className="small-p">The AI needs a small server so your API key never reaches the browser. In the project folder:</p>
        <pre className="bx-src">{`ANTHROPIC_API_KEY=... npm run interviewer\n# or an OpenAI-compatible API\nOPENAI_API_KEY=... MODEL=<model id> npm run interviewer\n# or a local model with Ollama (free, no key)\nOPENAI_BASE_URL=http://localhost:11434/v1 MODEL=llama3.2 npm run interviewer`}</pre>
        <div className="ai-row">
          <label className="small">
            Server URL{' '}
            <input
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                localStorage.setItem(URL_KEY, e.target.value);
              }}
            />
          </label>
          <button onClick={() => check()}>Check connection</button>
        </div>
        <p className="muted small">See server/README.md for the options. If you open this site from GitHub Pages, add its address to ALLOWED_ORIGINS.</p>
      </details>
    </section>
  );
}

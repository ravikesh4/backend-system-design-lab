import { useEffect, useRef, useState } from 'react';
import { EXERCISES, type Exercise } from '../exercises/data';
import type { RunResult } from '../exercises/harness';
import { runInWorker } from '../exercises/runner';
import { QAList } from '../ui/QA';
import { Page } from './Hub';
import { labRef } from './QuestionPages';

const SOLVED_KEY = 'ex-solved';
type Solved = Record<string, { solved: boolean; runs: number }>;
export const loadSolvedExercises = (): Solved => {
  try {
    return JSON.parse(localStorage.getItem(SOLVED_KEY) ?? '{}');
  } catch {
    return {};
  }
};
const codeKey = (id: string) => `ex-code-${id}`;
const LEVELS: Exercise['level'][] = ['Beginner', 'Intermediate', 'Advanced'];
const testCount = (x: Exercise) => (x.tests.match(/^test\(/gm) ?? []).length;

export function ExerciseList() {
  const solved = loadSolvedExercises();
  const done = EXERCISES.filter((x) => solved[x.id]?.solved).length;
  return (
    <Page
      crumb="Build it"
      title="🛠 Build it: code the core algorithms"
      summary="Write the pieces that backend systems are made of, in JavaScript, and check them against tests in your browser. The code runs in a Web Worker with a time limit, so a mistake cannot freeze the page, and nothing is sent anywhere."
    >
      <p className="muted small">
        {done} of {EXERCISES.length} solved. Each exercise links to the lab that animates the same idea, and ends with the follow-up questions an interviewer would ask.
      </p>
      {LEVELS.map((lvl) => (
        <section key={lvl} className="learn">
          <h3>{lvl}</h3>
          <div className="tpl-grid">
            {EXERCISES.filter((x) => x.level === lvl).map((x) => (
              <a key={x.id} className="tpl-card q-card" href={`#/interview/exercise/${x.id}`}>
                <div className="tpl-title">
                  {x.icon} {x.title}
                </div>
                <div className="tpl-chips">
                  <span className={`chip lvl-${x.level.toLowerCase()}`}>{x.level}</span>
                  <span className="chip">{testCount(x)} tests</span>
                  {solved[x.id]?.solved && <span className="chip">✔ solved</span>}
                </div>
                <div className="tpl-sum">{x.summary}</div>
                <span className="tpl-go">Write it →</span>
              </a>
            ))}
          </div>
        </section>
      ))}
    </Page>
  );
}

/**
 * Tab inserts two spaces, Enter keeps the indent, Cmd/Ctrl+Enter runs. Text goes in through the
 * browser's own insertText command, so the cursor and undo history stay correct.
 */
function onEditorKey(e: React.KeyboardEvent<HTMLTextAreaElement>, run: () => void) {
  const el = e.currentTarget;
  const insert = (text: string) => {
    e.preventDefault();
    if (!document.execCommand('insertText', false, text)) {
      el.setRangeText(text, el.selectionStart, el.selectionEnd, 'end');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  };
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault();
    run();
  } else if (e.key === 'Tab' && !e.shiftKey && !e.altKey) insert('  ');
  else if (e.key === 'Enter' && !e.shiftKey && !e.altKey) {
    const a = el.selectionStart;
    const line = el.value.slice(el.value.lastIndexOf('\n', a - 1) + 1, a);
    insert('\n' + line.match(/^\s*/)![0] + (/[{([]\s*$/.test(line) ? '  ' : ''));
  }
}

export function ExercisePage({ x }: { x: Exercise }) {
  const [code, setCode] = useState(() => localStorage.getItem(codeKey(x.id)) ?? x.starter);
  const [result, setResult] = useState<RunResult | null>(null);
  const [running, setRunning] = useState(false);
  const [hints, setHints] = useState(0);
  const [showTests, setShowTests] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [state, setState] = useState(() => loadSolvedExercises()[x.id] ?? { solved: false, runs: 0 });
  const runId = useRef(0);
  useEffect(() => {
    if (code === x.starter) localStorage.removeItem(codeKey(x.id));
    else localStorage.setItem(codeKey(x.id), code);
  }, [code, x]);
  const run = async () => {
    const id = ++runId.current;
    setRunning(true);
    const r = await runInWorker(code, x.tests);
    if (id !== runId.current) return;
    setRunning(false);
    setResult(r);
    const allPass = !r.error && r.results.length > 0 && r.results.every((t) => t.pass) && r.results.length === testCount(x);
    const next = { solved: state.solved || allPass, runs: state.runs + 1 };
    setState(next);
    const all = loadSolvedExercises();
    all[x.id] = next;
    localStorage.setItem(SOLVED_KEY, JSON.stringify(all));
  };
  const total = testCount(x);
  const passed = result?.results.filter((t) => t.pass).length ?? 0;
  const allPass = !!result && !result.error && passed === total;
  const refs = x.labs.map(labRef).filter((r): r is { href: string; title: string } => !!r);
  return (
    <Page crumb="Build it" title={`${x.icon} Build it: ${x.title}`} summary={x.summary}>
      <div className="q-meta">
        <span className={`chip lvl-${x.level.toLowerCase()}`}>{x.level}</span>
        <span className="chip">{total} tests</span>
        <span className="chip">JavaScript</span>
        {state.solved && <span className="chip">✔ solved</span>}
      </div>
      <section className="learn">
        <h3>The task</h3>
        {x.task.map((p, k) => (
          <p key={k} className="bx-task">
            {p}
          </p>
        ))}
        <p className="muted small">
          Available in your code: <code>hash(str, seed)</code> (an unsigned 32-bit hash) and <code>console.log</code> (output appears below the results). Press <kbd>⌘</kbd>/<kbd>Ctrl</kbd> + <kbd>Enter</kbd> to run.
        </p>
      </section>
      <div className="bx-work">
        <section className="learn bx-editor">
          <div className="bx-bar">
            <h3>Your code</h3>
            <div className="q-actions">
              <button className="primary" onClick={run} disabled={running}>
                {running ? 'Running…' : '▶ Run tests'}
              </button>
              <button
                onClick={() => {
                  if (code === x.starter || confirm('Replace your code with the starter code?')) {
                    setCode(x.starter);
                    setResult(null);
                  }
                }}
              >
                ↺ Reset
              </button>
            </div>
          </div>
          <textarea className="bx-code" value={code} spellCheck={false} autoCapitalize="off" autoCorrect="off" onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => onEditorKey(e, run)} aria-label="Your code" />
        </section>
        <section className="learn bx-results">
          <h3>Tests</h3>
          {!result && !running && <p className="muted small">Run the tests to see which pass. The starter code fails all {total}.</p>}
          {running && <p className="muted small">Running in a Web Worker…</p>}
          {result && (
            <>
              <div className={`bx-sum ${allPass ? 'ok' : 'bad'}`}>
                {allPass ? '✔ ' : ''}
                {passed} / {total} tests pass · {result.ms} ms
              </div>
              {result.error && <div className="bx-error">{result.error}</div>}
              <ul className="bx-list">
                {result.results.map((t) => (
                  <li key={t.name} className={t.pass ? 'pass' : 'fail'}>
                    <span className="bx-mark">{t.pass ? '✔' : '✖'}</span>
                    <span>
                      {t.name}
                      {!t.pass && t.message && <span className="bx-msg">{t.message}</span>}
                    </span>
                  </li>
                ))}
                {result.timedOut && (
                  <li className="fail">
                    <span className="bx-mark">⏱</span>
                    <span>{result.timedOut} did not finish</span>
                  </li>
                )}
              </ul>
              {result.logs.length > 0 && (
                <>
                  <h4>Console output</h4>
                  <pre className="bx-logs">{result.logs.join('\n')}</pre>
                </>
              )}
            </>
          )}
          <div className="q-actions">
            {hints < x.hints.length && <button onClick={() => setHints((h) => h + 1)}>💡 Hint ({hints}/{x.hints.length})</button>}
            <button onClick={() => setShowTests((v) => !v)}>{showTests ? 'Hide' : 'Show'} the test code</button>
            <button onClick={() => setShowSolution((v) => !v)}>{showSolution ? 'Hide' : 'Show'} a reference solution</button>
          </div>
          {hints > 0 && (
            <ul className="hints">
              {x.hints.slice(0, hints).map((h, k) => (
                <li key={k}>💡 {h}</li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {showTests && (
        <section className="learn">
          <h3>Test code</h3>
          <pre className="bx-src">{x.tests}</pre>
        </section>
      )}
      {showSolution && (
        <section className="learn">
          <h3>Reference solution</h3>
          <p className="muted small">Try for a while first: reading a solution teaches far less than getting stuck and unstuck.</p>
          <pre className="bx-src">{x.solution}</pre>
          <button onClick={() => (code === x.starter || confirm('Replace your code with the reference solution?')) && setCode(x.solution)}>Load it into the editor</button>
        </section>
      )}
      {(allPass || state.solved) && (
        <section className="learn">
          <h3>{allPass ? '✔ All tests pass. ' : ''}What interviewers look for</h3>
          <ul>
            {x.notes.map((n, k) => (
              <li key={k}>{n}</li>
            ))}
          </ul>
        </section>
      )}
      {refs.length > 0 && (
        <section className="learn">
          <h3>See it animated</h3>
          <div className="concept-labs">
            {refs.map((r) => (
              <a key={r.href} className="chip" href={r.href}>
                {r.title}
              </a>
            ))}
          </div>
        </section>
      )}
      <QAList items={x.followUps} title="🎤 Follow-up questions" />
    </Page>
  );
}

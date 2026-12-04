import { useEffect, useState } from "react";
import type { DesignQuestion } from "./questions";
import {
  compareAnswer,
  offlineFollowUp,
  offlineReview,
  type FollowUp,
  type OfflineReview,
} from "./review";

interface Turn {
  role: "interviewer" | "candidate";
  text: string;
  step: string;
  /** The model answer the candidate's reply is compared with. */
  model?: FollowUp;
}

/**
 * Mock interviewer on the practice page. It is rule-based code in the app: it picks follow-up
 * questions from the question's deep dives and follow-ups, compares answers with the model answers,
 * and reviews notes against the reference. No AI model and no network call.
 */
export function Interviewer({
  q,
  notes,
  phases,
  current,
}: {
  q: DesignQuestion;
  notes: Record<string, string>;
  phases: { id: string; name: string }[];
  current: string;
}) {
  const [step, setStep] = useState(current);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [answer, setAnswer] = useState("");
  const [review, setReview] = useState<OfflineReview | null>(null);
  useEffect(() => setStep(current), [current]);

  const ask = () => {
    const asked = turns
      .filter((t) => t.role === "interviewer" && t.model)
      .map((t) => t.model!.q);
    const f = offlineFollowUp(q, notes, step, asked);
    setTurns((t) => [...t, { role: "interviewer", text: f.q, step, model: f }]);
  };
  const reply = () => {
    const text = answer.trim();
    if (!text) return;
    setAnswer("");
    const last = [...turns]
      .reverse()
      .find((t) => t.role === "interviewer" && t.step === step && t.model);
    const m = last?.model;
    let feedback = "Ask a follow-up first.";
    if (m) {
      const fb = compareAnswer(text, m.a);
      feedback = m.generic
        ? `Compare with the reference: ${m.a}`
        : fb.missing.length === 0
          ? `You covered the main points${fb.covered.length ? ` (${fb.covered.join(", ")})` : ""}. Model answer: ${m.a}`
          : `${fb.covered.length ? `You mentioned ${fb.covered.join(", ")}. ` : ""}Not mentioned yet: ${fb.missing.join(", ")}. Model answer: ${m.a}`;
    }
    setTurns((t) => [
      ...t,
      { role: "candidate", text, step },
      { role: "interviewer", text: feedback, step },
    ]);
  };

  const stepName = (id: string) => phases.find((p) => p.id === id)?.name ?? id;
  const shown = turns.filter((t) => t.step === step);
  return (
    <section className="learn" id="interviewer">
      <h3>🎙 Mock interviewer</h3>
      <p className="muted small">
        The interviewer is simulated by code in this app: it picks follow-up
        questions about the parts your notes miss, compares your answers with
        the model answers, and reviews your notes against the reference answer.
        No AI model is used and nothing leaves the browser.
      </p>
      <div className="ai-row">
        <label className="small">
          Step{" "}
          <select value={step} onChange={(e) => setStep(e.target.value)}>
            {phases.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <button className="primary" onClick={ask}>
          ❓ Ask me a follow-up
        </button>
        <button onClick={() => setReview(offlineReview(q, notes))}>
          📊 Review my notes
        </button>
      </div>
      {shown.length > 0 && (
        <div className="chat">
          {shown.map((t, k) => (
            <div key={k} className={`chat-msg ${t.role}`}>
              <b>{t.role === "interviewer" ? "Interviewer" : "You"}</b>
              <p>{t.text}</p>
            </div>
          ))}
          <div className="chat-reply">
            <textarea
              className="notes-box"
              rows={3}
              value={answer}
              placeholder="Answer out loud first, then type the key points…"
              onChange={(e) => setAnswer(e.target.value)}
              onKeyDown={(e) =>
                e.key === "Enter" && (e.metaKey || e.ctrlKey) && reply()
              }
            />
            <button onClick={reply} disabled={!answer.trim()}>
              Send answer
            </button>
          </div>
        </div>
      )}
      {review && (
        <div className="grade">
          <h4>
            Review · {Math.round(review.overall * 100)}% of reference concepts
            covered
          </h4>
          <div className="grade-grid">
            {review.rubric.map((r) => (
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
              {review.steps.map((s) => (
                <tr key={s.step}>
                  <td>
                    <b>{stepName(s.step)}</b>
                    <div className="muted small">
                      {Math.round(s.score * 100)}%
                    </div>
                  </td>
                  <td className="ok-text">
                    {[
                      ...s.covered,
                      ...s.elsewhere.map((x) => `${x} (in another step)`),
                    ].join(", ") || "—"}
                  </td>
                  <td className="bad-text">{s.missing.join(", ") || "—"}</td>
                  <td>{s.tips.join(" ") || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {review.followUps.length > 0 && (
            <>
              <h4>Questions an interviewer would likely ask you next</h4>
              <ul>
                {review.followUps.map((f, k) => (
                  <li key={k}>{f.q}</li>
                ))}
              </ul>
            </>
          )}
          <p className="muted small">
            This review counts concepts, not quality: mentioning "cache" is not
            the same as using it well. Use it to find gaps, then compare with
            the reference.
          </p>
        </div>
      )}
    </section>
  );
}

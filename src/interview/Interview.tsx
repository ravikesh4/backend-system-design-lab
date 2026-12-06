import { ITEMS as ALGO_ITEMS } from "../algo";
import {
  CheatSheets,
  Companies,
  Estimation,
  Framework,
  Home,
  SECTIONS,
} from "./Hub";
import { EXERCISE, EXERCISES } from "../exercises/data";
import { INCIDENTS } from "../incidents/data";
import { ExerciseList, ExercisePage } from "./Exercises";
import { API_REVIEWS, LLD } from "../lld/data";
import { ApiReviewPage, LldList, LldPage } from "./Lld";
import { DOC_REVIEWS } from "../staff/data";
import { StaffPage } from "./Staff";
import { ProgressPage } from "./Progress";
import { IncidentList, IncidentPage, Postmortems } from "./Incidents";
import { Flashcards, Practice, QuestionBank, QuestionPage } from "./QuestionPages";
import { Q_CATEGORIES, QUESTION, QUESTIONS } from "./questions";
import { THEME_Q } from "./themes";

const ALL_SECTIONS = [
  SECTIONS[0],
  { id: "progress", icon: "📈", name: "My progress" },
  ...SECTIONS.slice(1),
  { id: "questions", icon: "❓", name: "Question bank" },
  { id: "practice", icon: "⏱", name: "Practice (timed)" },
  { id: "flashcards", icon: "🃏", name: "Flashcards" },
  { id: "exercises", icon: "🛠", name: "Build it (code)" },
  { id: "lld", icon: "🧩", name: "Low-level & API design" },
  { id: "staff", icon: "🧭", name: "Senior & staff skills" },
  { id: "incidents", icon: "🚨", name: "Incident drills" },
  { id: "postmortems", icon: "📚", name: "Real postmortems" },
];



/** Interview prep pages under #/interview/<sub>. */
export function InterviewView({ sub, q }: { sub: string; q: string }) {
  const [page, arg] = sub.split("/");
  if (page === "framework") return <Framework />;
  if (page === "estimation") return <Estimation />;
  if (page === "cheatsheets") return <CheatSheets />;
  if (page === "companies")
    return (
      <Companies
        themeLinks={(t) =>
          THEME_Q[t] ? `#/interview/q/${THEME_Q[t]}` : undefined
        }
      />
    );
  if (page === "questions") return <QuestionBank query={q} />;
  if (page === "q") {
    const question = QUESTION.get(arg ?? "");
    if (question) return <QuestionPage key={question.id} q={question} />;
    return <QuestionBank query={q} />;
  }
  if (page === "practice") return <Practice id={arg} />;
  if (page === "flashcards") return <Flashcards />;
  if (page === "exercises") return <ExerciseList />;
  if (page === "exercise") {
    const x = EXERCISE.get(arg ?? "");
    if (x) return <ExercisePage key={x.id} x={x} />;
    return <ExerciseList />;
  }
  if (page === "lld") {
    const d = LLD.find((x) => x.id === arg);
    return d ? <LldPage key={d.id} d={d} /> : <LldList />;
  }
  if (page === "api") {
    const r = API_REVIEWS.find((x) => x.id === arg);
    return r ? <ApiReviewPage key={r.id} r={r} /> : <LldList />;
  }
  if (page === "progress") return <ProgressPage />;
  if (page === "staff") return <StaffPage />;
  if (page === "doc") {
    const r = DOC_REVIEWS.find((x) => x.id === arg);
    return r ? <ApiReviewPage key={r.id} r={r} kind="doc" /> : <StaffPage />;
  }
  if (page === "incidents") return <IncidentList />;
  if (page === "incident") {
    const x = INCIDENTS.find((i) => i.id === arg);
    if (x) return <IncidentPage key={x.id} x={x} />;
    return <IncidentList />;
  }
  if (page === "postmortems") return <Postmortems />;
  return (
    <Home
      extra={
        <>
          <a className="iv-card hot" href="#/interview/progress">
            <b>📈 My progress</b>
            <span>
              Every lab, exercise, design, question, drill and review in three
              levels, with what you have done and what to do next.
            </span>
          </a>
          <a className="iv-card hot" href="#/interview/questions">
            <b>❓ Question bank</b>
            <span>
              {QUESTIONS.length} classic questions with full walkthroughs:
              requirements, estimates, API, design, deep dives, follow-ups.
            </span>
          </a>
          <a className="iv-card hot" href="#/interview/practice">
            <b>⏱ Practice</b>
            <span>
              A timed 45-minute mock with a notes area per step, then the
              reference answer and a self-review rubric.
            </span>
          </a>
          <a className="iv-card hot" href="#/interview/flashcards">
            <b>🃏 Flashcards</b>
            <span>
              Every interview question from the labs and the question bank, with
              spaced repetition.
            </span>
          </a>
          <a className="iv-card hot" href="#/interview/exercises">
            <b>🛠 Build it</b>
            <span>
              {EXERCISES.length} coding exercises checked by tests in your
              browser: LRU cache, rate limiters, consistent hashing, Bloom
              filter, Raft voting and more.
            </span>
          </a>
          <a className="iv-card hot" href="#/algo">
            <b>🧮 Algorithms and coding rounds</b>
            <span>
              {ALGO_ITEMS.length} algorithms and LeetCode, HackerRank and
              HackerEarth problems, animated line by line, with brute force vs
              optimal measured on the same inputs.
            </span>
          </a>
          <a className="iv-card hot" href="#/interview/lld">
            <b>🧩 Low-level and API design</b>
            <span>
              {LLD.length} object-oriented designs with classes, patterns and
              working code, and {API_REVIEWS.length} API reviews to practise
              finding problems.
            </span>
          </a>
          <a className="iv-card hot" href="#/interview/staff">
            <b>🧭 Senior and staff skills</b>
            <span>
              Design docs with a full example, doc reviews to practise,
              decision records, techniques for legacy systems and a review
              checklist.
            </span>
          </a>
          <a className="iv-card hot" href="#/interview/incidents">
            <b>🚨 Incident drills</b>
            <span>
              {INCIDENTS.length} on-call scenarios with dashboards, logs and
              traces. Find the root cause, then read how to fix and prevent it.
            </span>
          </a>
          <a className="iv-card hot" href="#/interview/postmortems">
            <b>📚 Real postmortems</b>
            <span>
              Public outage reports from AWS, GitHub, Cloudflare, Meta,
              CrowdStrike and others, linked to the labs that explain them.
            </span>
          </a>
        </>
      }
    />
  );
}

export function InterviewNav({ sub, q }: { sub: string; q: string }) {
  const [page, arg] = sub.split("/");
  const query = q.trim().toLowerCase();
  const shown = QUESTIONS.filter(
    (x) =>
      !query ||
      [x.title, x.also ?? "", x.category].some((s) =>
        s.toLowerCase().includes(query),
      ),
  );
  return (
    <>
      <div className="navgroup">
        <div className="navcat">Interview prep</div>
        {ALL_SECTIONS.map((s) => (
          <a
            key={s.id}
            href={`#/interview${s.id ? `/${s.id}` : ""}`}
            className={
              (page === s.id ||
                (page === "incident" && s.id === "incidents") ||
                (page === "exercise" && s.id === "exercises") ||
                (page === "api" && s.id === "lld") ||
                (page === "doc" && s.id === "staff")) &&
              !(s.id === "practice" && arg)
                ? "on"
                : ""
            }
          >
            {s.icon} {s.name}
          </a>
        ))}
      </div>
      {Q_CATEGORIES.map((c) => {
        const items = shown.filter((x) => x.category === c);
        if (!items.length) return null;
        return (
          <div key={c} className="navgroup">
            <div className="navcat">{c}</div>
            {items.map((x) => (
              <a
                key={x.id}
                href={`#/interview/q/${x.id}`}
                className={
                  (page === "q" || page === "practice") && arg === x.id
                    ? "on"
                    : ""
                }
              >
                {x.icon} {x.title}
                <span className={`navlvl lvl-${x.level.toLowerCase()}`}>
                  {" "}
                  {x.level[0]}
                </span>
              </a>
            ))}
          </div>
        );
      })}
      {!shown.length && <div className="empty">No question matches “{q}”.</div>}
    </>
  );
}

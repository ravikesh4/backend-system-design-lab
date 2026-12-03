import {
  CheatSheets,
  Companies,
  Estimation,
  Framework,
  Home,
  SECTIONS,
} from "./Hub";
import { Flashcards, Practice, QuestionBank, QuestionPage } from "./QuestionPages";
import { Q_CATEGORIES, QUESTION, QUESTIONS } from "./questions";

const ALL_SECTIONS = [
  ...SECTIONS,
  { id: "questions", icon: "❓", name: "Question bank" },
  { id: "practice", icon: "⏱", name: "Practice (timed)" },
  { id: "flashcards", icon: "🃏", name: "Flashcards" },
];

/** Company "themes" that have a full walkthrough in the question bank. */
const THEME_Q: Record<string, string> = {
  "Shopping cart, orders and inventory": "ecommerce",
  "Notification system": "notification-system",
  "Rate limiter": "rate-limiter",
  "Distributed cache or key-value store": "distributed-cache",
  "Delivery tracking": "uber",
  "Web crawler": "web-crawler",
  "Search autocomplete": "typeahead",
  "YouTube or video upload": "youtube",
  "Google Docs (collaborative editing)": "google-docs",
  "Maps or nearby search": "google-maps",
  "Distributed key-value store": "kv-store",
  "News feed": "news-feed",
  "Messenger or WhatsApp": "chat",
  "Live comments": "live-comments",
  Instagram: "instagram",
  "Top-K or trending": "top-k",
  "Proximity (nearby friends, places)": "yelp",
  "Chat or presence (Teams)": "chat",
  "File storage and sync (OneDrive)": "dropbox",
  "URL shortener": "url-shortener",
  "Calendar or email": "email-service",
  "Video streaming and CDN": "video-streaming",
  "Metrics and monitoring": "metrics-monitoring",
};

export const themeQuestion = (theme: string) => THEME_Q[theme];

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
  return (
    <Home
      extra={
        <>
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
              page === s.id && !(s.id === "practice" && arg) ? "on" : ""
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

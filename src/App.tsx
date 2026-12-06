import { useEffect, useMemo, useState } from "react";
import { CLOUD_CATEGORIES } from "./cloud/catalog";
import { SERVICES } from "./cloud/services";
import type { Provider } from "./cloud/types";
import { CloudHome, CloudNav, ComparePage, ServicePage } from "./cloud/ui";
import { CATEGORIES, labs } from "./labs";
import { InterviewNav, InterviewView } from "./interview/Interview";
import { AlgoNav, AlgoView } from "./algo/Page";
import { ITEMS as ALGO_ITEMS } from "./algo";
import { Studio } from "./studio/Studio";
import { LabView } from "./ui/LabView";
import { LAB_LEVEL } from "./progress/levels";

const route = () => location.hash.replace(/^#\/?/, "");

export function App() {
  const [path, setPath] = useState(route);
  const [q, setQ] = useState("");
  const [provider, setProvider] = useState<Provider | "all">("all");

  useEffect(() => {
    const on = () => {
      setPath(route());
      document.querySelector(".main")?.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  const interview = path === "interview" || path.startsWith("interview/");
  const isub = interview ? path.replace(/^interview\/?/, "") : "";
  const cloud = path === "cloud" || path.startsWith("cloud/");
  const sub = cloud ? path.replace(/^cloud\/?/, "") : "";
  const algo = path === "algo" || path.startsWith("algo/");
  const asub = algo ? path.replace(/^algo\/?/, "") : "";
  const lab =
    labs.find((l) => l.id === path) ??
    labs.find((l) => l.id === "cache-aside") ??
    labs[0];
  const topicCount = useMemo(
    () => new Set(labs.flatMap((l) => l.topics)).size,
    [],
  );
  const query = q.trim().toLowerCase();
  const shown = labs.filter(
    (l) =>
      !query ||
      [l.title, l.category, l.summary, ...l.topics].some((s) =>
        s.toLowerCase().includes(query),
      ),
  );

  let main;
  if (algo) main = <AlgoView sub={asub} q={q} />;
  else if (interview) main = <InterviewView sub={isub} q={q} />;
  else if (!cloud) main = <LabView key={lab.id} lab={lab} />;
  else if (sub === "studio" || sub.startsWith("studio/"))
    main = <Studio open={sub.slice(7) || undefined} />;
  else if (sub.startsWith("cat/"))
    main = (
      <ComparePage
        cat={
          CLOUD_CATEGORIES.find((c) => c.id === sub.slice(4)) ??
          CLOUD_CATEGORIES[0]
        }
      />
    );
  else {
    const svc = SERVICES.find((s) => s.id === sub);
    main = svc ? <ServicePage key={svc.id} s={svc} /> : <CloudHome />;
  }

  return (
    <div className="app">
      <nav className="sidebar">
        <a className="brand" href={algo ? "#/algo" : interview ? "#/interview" : cloud ? "#/cloud" : `#/${labs[0].id}`}>
          <span className="logo">🧪</span>
          <span>
            <b>Backend Lab</b>
            <small>
              {algo
                ? `${ALGO_ITEMS.length} algorithms and coding problems`
                : interview
                ? "System design interview prep"
                : cloud
                ? `${SERVICES.length} cloud services · AWS, Azure, GCP`
                : `${labs.length} live labs · ${topicCount} roadmap topics`}
            </small>
          </span>
        </a>
        <div className="modes">
          <a className={cloud || interview || algo ? "" : "on"} href="#/cache-aside">
            🧩 Backend concepts
          </a>
          <a className={cloud ? "on" : ""} href="#/cloud">
            ☁️ Cloud services
          </a>
          <a className={interview ? "on" : ""} href="#/interview">
            🎤 Interview prep
          </a>
          <a className={algo ? "on" : ""} href="#/algo">
            🧮 Algorithms
          </a>
        </div>
        <input
          className="search"
          placeholder={
            algo
              ? "Search: binary search, two sum, dp…"
              : interview
              ? "Search questions: feed, chat, payments…"
              : cloud
              ? "Search: s3, queue, kubernetes…"
              : "Search: redis, jwt, kafka…"
          }
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {algo ? (
          <AlgoNav sub={asub} q={q} />
        ) : interview ? (
          <InterviewNav sub={isub} q={q} />
        ) : cloud ? (
          <>
            <a
              className={`studio-link${sub === "studio" || sub.startsWith("studio/") ? " on" : ""}`}
              href="#/cloud/studio"
            >
              🧱 System Design Studio
              <small>combine services · test with real traffic</small>
            </a>
            <div className="prov-filter">
              {(["all", "aws", "azure", "gcp"] as const).map((p) => (
                <button
                  key={p}
                  className={provider === p ? "on" : ""}
                  onClick={() => setProvider(p)}
                >
                  {p === "all"
                    ? "All"
                    : p === "aws"
                      ? "AWS"
                      : p === "azure"
                        ? "Azure"
                        : "GCP"}
                </button>
              ))}
            </div>
            <CloudNav current={sub} q={q} provider={provider} />
          </>
        ) : (
          <>
            {CATEGORIES.map((cat) => {
              const items = shown.filter((l) => l.category === cat);
              if (!items.length) return null;
              return (
                <div key={cat} className="navgroup">
                  <div className="navcat">{cat}</div>
                  {items.map((l) => (
                    <a
                      key={l.id}
                      href={`#/${l.id}`}
                      className={l.id === lab.id ? "on" : ""}
                    >
                      <span className="navnum">
                        {String(labs.indexOf(l) + 1).padStart(2, "0")}
                      </span>
                      {l.title}
                      {LAB_LEVEL[l.id] && (
                        <span
                          className={`navlvl lvl-${LAB_LEVEL[l.id].toLowerCase()}`}
                        >
                          {" "}
                          {LAB_LEVEL[l.id][0]}
                        </span>
                      )}
                    </a>
                  ))}
                </div>
              );
            })}
            {!shown.length && (
              <div className="empty">No lab matches “{q}”.</div>
            )}
          </>
        )}
      </nav>
      <main className="main">{main}</main>
    </div>
  );
}

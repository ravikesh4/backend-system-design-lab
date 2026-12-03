import { CLOUD_CATEGORIES, type CloudCategory } from "./catalog";
import { SERVICES } from "./services";
import type { CloudService, Fit, Provider, Status } from "./types";
import { LabView } from "../ui/LabView";
import { QAList } from "../ui/QA";
import { CATEGORY_QA, serviceQA } from "./interview";

const FIT_TEXT: Record<Fit, string> = {
  g: "great fit",
  a: "works, with caveats",
  r: "poor fit",
};
const FIT_DOT: Record<Fit, string> = { g: "🟢", a: "🟠", r: "🔴" };
const OPS_TEXT: Record<Fit, string> = {
  g: "little to operate",
  a: "some operations work",
  r: "a lot to operate",
};
export const PROVIDER: Record<Provider, { name: string; short: string }> = {
  aws: { name: "Amazon Web Services", short: "AWS" },
  azure: { name: "Microsoft Azure", short: "Azure" },
  gcp: { name: "Google Cloud", short: "GCP" },
};
export const STATUS: Record<
  Status,
  { label: string; cls: string; text: string }
> = {
  ga: { label: "available", cls: "st-ga", text: "Generally available." },
  preview: {
    label: "preview",
    cls: "st-preview",
    text: "In preview: features and pricing may change.",
  },
  maintenance: {
    label: "closed to new customers",
    cls: "st-maint",
    text: "Existing customers can keep using it, but new customers cannot sign up. Plan to move.",
  },
  sunset: {
    label: "end of support announced",
    cls: "st-sunset",
    text: "AWS has announced an end-of-support date. Migrate before then.",
  },
  retired: {
    label: "retired",
    cls: "st-retired",
    text: "No longer available. Listed so you recognise it in older systems and know what replaced it.",
  },
};

export const catOf = (id: string): CloudCategory =>
  CLOUD_CATEGORIES.find((c) => c.id === id) ?? CLOUD_CATEGORIES[0];

export function FitPills({
  s,
  compact,
}: {
  s: CloudService;
  compact?: boolean;
}) {
  if (!s.fit) return <span className="muted small">—</span>;
  const labels = ["Small", "Medium", "Large"];
  return (
    <span className="fits">
      {s.fit.map((f, k) => (
        <span
          key={k}
          className={`fit fit-${f}`}
          title={`${labels[k]} scale: ${FIT_TEXT[f]}`}
        >
          {FIT_DOT[f]} {compact ? labels[k][0] : labels[k]}
        </span>
      ))}
      {s.ops && (
        <span
          className={`fit fit-${s.ops}`}
          title={`Operations: ${OPS_TEXT[s.ops]}`}
        >
          {FIT_DOT[s.ops]} {compact ? "Ops" : "Ops effort"}
        </span>
      )}
    </span>
  );
}

function StatusBadge({ s }: { s: CloudService }) {
  if (s.status === "ga") return null;
  return (
    <span className={`status ${STATUS[s.status].cls}`}>
      {STATUS[s.status].label}
    </span>
  );
}

function ServiceHeader({ s }: { s: CloudService }) {
  return (
    <div className="svc-head">
      <span className={`prov prov-${s.provider}`}>
        {PROVIDER[s.provider].short}
      </span>
      <a className="chip" href={`#/cloud/cat/${s.cat}`}>
        {catOf(s.cat).icon} {catOf(s.cat).name}
      </a>
      <StatusBadge s={s} />
      <FitPills s={s} />
      {s.deep && <span className="chip deep">⚙️ hands-on lab: real logic</span>}
    </div>
  );
}

const byName = new Map(SERVICES.map((x) => [x.name.toLowerCase(), x]));
function findService(name: string): CloudService | undefined {
  const n = name.toLowerCase().replace(/\s*\(.*\)$/, "");
  return (
    byName.get(n) ??
    SERVICES.find(
      (x) =>
        x.name.toLowerCase().endsWith(" " + n) ||
        x.name.toLowerCase() === "amazon " + n ||
        x.name.toLowerCase() === "aws " + n,
    )
  );
}

function NameLink({ name }: { name: string }) {
  const hit = findService(name);
  return hit ? <a href={`#/cloud/${hit.id}`}>{name}</a> : <>{name}</>;
}

function ServiceInfo({ s }: { s: CloudService }) {
  const others = SERVICES.filter(
    (x) => x.cat === s.cat && x.id !== s.id && x.status !== "retired",
  ).slice(0, 12);
  return (
    <>
    <section className="learn" id="explain">
      <h3>📖 {s.name}: when to use it and what to use instead</h3>
      <p className="ex-what">{s.what}</p>
      {s.status !== "ga" && (
        <div className={`status-box ${STATUS[s.status].cls}`}>
          <b>Status: {STATUS[s.status].label}.</b> {STATUS[s.status].text}{" "}
          {s.note}
        </div>
      )}
      <div className="ex-grid">
        <div className="ex-main">
          {s.fit && (
            <>
              <h4>Scale fit</h4>
              <table className="fit-table">
                <tbody>
                  {(
                    [
                      "Small (side project, startup)",
                      "Medium (growing product, a team)",
                      "Large (high traffic, many teams)",
                    ] as const
                  ).map((lbl, k) => (
                    <tr key={lbl}>
                      <td>{lbl}</td>
                      <td className={`fit-${s.fit![k]}`}>
                        {FIT_DOT[s.fit![k]]} {FIT_TEXT[s.fit![k]]}
                      </td>
                    </tr>
                  ))}
                  {s.ops && (
                    <tr>
                      <td>Operations effort</td>
                      <td className={`fit-${s.ops}`}>
                        {FIT_DOT[s.ops]} {OPS_TEXT[s.ops]}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              {s.why && <p className="why">{s.why}</p>}
            </>
          )}
          {s.use.length > 0 && (
            <>
              <h4>✅ Use it when</h4>
              <ul>
                {s.use.map((u) => (
                  <li key={u}>{u}</li>
                ))}
              </ul>
            </>
          )}
          {s.avoid.length > 0 && (
            <>
              <h4>⛔ Avoid it when</h4>
              <ul>
                {s.avoid.map((u) => (
                  <li key={u}>{u}</li>
                ))}
              </ul>
            </>
          )}
          {s.alts.length > 0 && (
            <>
              <h4>🔁 Alternatives and what changes if you switch</h4>
              <table className="alt-table">
                <tbody>
                  {s.alts.map((a) => (
                    <tr key={a.name}>
                      <td>
                        <NameLink name={a.name} />
                      </td>
                      <td>{a.effect}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
        <div className="ex-side">
          <div className="ex-card">
            <h4>☁️ On other clouds</h4>
            <dl>
              {s.aws && (
                <div className="ex-def">
                  <dt>AWS</dt>
                  <dd>
                    <NameLink name={s.aws} />
                  </dd>
                </div>
              )}
              {s.az && s.provider !== "azure" && (
                <div className="ex-def">
                  <dt>Azure</dt>
                  <dd>
                    <NameLink name={s.az} />
                  </dd>
                </div>
              )}
              {s.gcp && s.provider !== "gcp" && (
                <div className="ex-def">
                  <dt>Google Cloud</dt>
                  <dd>
                    <NameLink name={s.gcp} />
                  </dd>
                </div>
              )}
              {!s.aws && !s.az && !s.gcp && (
                <dd className="muted">No direct equivalent.</dd>
              )}
            </dl>
          </div>
          {s.price && (
            <div className="ex-card">
              <h4>💵 How you pay</h4>
              <p className="small-p">{s.price}</p>
            </div>
          )}
          <div className="ex-card">
            <h4>
              {catOf(s.cat).icon} Same category ·{" "}
              <a href={`#/cloud/cat/${s.cat}`}>compare all</a>
            </h4>
            <ul className="mini-list">
              {others.map((o) => (
                <li key={o.id}>
                  <a href={`#/cloud/${o.id}`}>{o.name}</a>{" "}
                  <FitPills s={o} compact />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
    <QAList items={serviceQA(s)} id="interview" title={`🎤 Interview questions: ${s.name}`} intro="Built from this page: when to use it, when not, how it scales, alternatives, pricing and equivalents. The category compare page has broader questions." />
    </>
  );
}

export function ServicePage({ s }: { s: CloudService }) {
  return (
    <LabView
      key={s.lab.id}
      lab={s.lab}
      headerExtra={<ServiceHeader s={s} />}
      info={<ServiceInfo s={s} />}
    />
  );
}

function Legend() {
  return (
    <div className="legend">
      <span>
        <b>Ratings:</b>
      </span>
      <span className="fit fit-g">🟢 great fit</span>
      <span className="fit fit-a">🟠 works, with caveats</span>
      <span className="fit fit-r">🔴 poor fit</span>
      <span className="muted">
        · for Small / Medium / Large scale, and Ops effort (green = little to
        run)
      </span>
    </div>
  );
}

export function ComparePage({ cat }: { cat: CloudCategory }) {
  const rows = SERVICES.filter((s) => s.cat === cat.id).sort(
    (a, b) => Number(a.status === "retired") - Number(b.status === "retired"),
  );
  return (
    <div className="lab">
      <header className="lab-head">
        <div>
          <div className="crumbs">
            <a href="#/cloud">Cloud services</a> · compare
          </div>
          <h2>
            {cat.icon} {cat.name}
          </h2>
          <p className="summary">{cat.guide}</p>
          <Legend />
        </div>
      </header>
      <div className="panel">
        <div className="table-wrap tall">
          <table className="compare">
            <thead>
              <tr>
                <th>Service</th>
                <th>What it is</th>
                <th>Scale fit · ops</th>
                <th>How you pay</th>
                <th>Azure</th>
                <th>Google Cloud</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr
                  key={s.id}
                  className={s.status === "retired" ? "retired-row" : ""}
                >
                  <td>
                    <a href={`#/cloud/${s.id}`}>{s.name}</a>
                    <div>
                      {s.provider !== "aws" && (
                        <span className={`prov prov-${s.provider}`}>
                          {PROVIDER[s.provider].short}
                        </span>
                      )}
                      <StatusBadge s={s} />
                      {s.deep && <span className="chip deep">⚙️ hands-on</span>}
                    </div>
                  </td>
                  <td className="wrap">{s.what}</td>
                  <td>
                    <FitPills s={s} compact />
                  </td>
                  <td className="wrap small">{s.price}</td>
                  <td className="wrap small">
                    {s.provider === "azure" ? "—" : (s.az ?? "—")}
                  </td>
                  <td className="wrap small">
                    {s.provider === "gcp" ? "—" : (s.gcp ?? "—")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <QAList items={CATEGORY_QA[cat.id] ?? []} id="interview" title={`🎤 Interview questions: ${cat.name}`} />
    </div>
  );
}

export function CloudHome() {
  const live = SERVICES.filter((s) => s.status !== "retired").length;
  const counts = (p: Provider) =>
    SERVICES.filter((s) => s.provider === p).length;
  return (
    <div className="lab">
      <header className="lab-head">
        <div>
          <div className="crumbs">Cloud services</div>
          <h2>☁️ Cloud services: see them work, know when to use them</h2>
          <p className="summary">
            {SERVICES.length} services: {counts("aws")} from AWS (every service
            in the AWS overview plus recent launches; {SERVICES.length - live}{" "}
            retired ones are kept and marked), and{" "}
            {counts("azure") + counts("gcp")} from Azure and Google Cloud that
            AWS does not have in the same form. Open a service to run its
            animated flow, see how well it fits small, medium and large scale,
            and what changes if you pick an alternative.
          </p>
          <Legend />
          <p className="summary small-p">
            ⚙️ marks hands-on labs where real logic runs (S3 versioning, IAM
            policy evaluation, VPC packet routing, DynamoDB throttling, SQS
            visibility timeouts, Route 53 routing). The others are animated
            flows of how the service is used. Ratings are guidance from typical
            usage, not benchmarks.
          </p>
        </div>
      </header>
      <a className="studio-banner" href="#/cloud/studio">
        <span className="sb-icon">🧱</span>
        <span>
          <b>System Design Studio</b>
          <span className="sb-text">
            Combine services into complete systems (Instagram-style feeds,
            Netflix streaming, IRCTC Tatkal booking, Stripe/Razorpay payments,
            banking interest and more), drag and drop your own, and send traffic
            through them to see load, latency, failures and cost.
          </span>
        </span>
        <span className="tpl-go">Open the studio →</span>
      </a>
      <div className="cat-grid">
        {CLOUD_CATEGORIES.map((c) => {
          const n = SERVICES.filter((s) => s.cat === c.id).length;
          return (
            <a key={c.id} className="cat-card" href={`#/cloud/cat/${c.id}`}>
              <div className="cat-title">
                {c.icon} {c.name} <span className="muted">· {n}</span>
              </div>
              <div className="cat-guide">
                {c.guide.split(". ").slice(0, 2).join(". ")}.
              </div>
            </a>
          );
        })}
      </div>
    </div>
  );
}

export function CloudNav({
  current,
  q,
  provider,
}: {
  current: string;
  q: string;
  provider: Provider | "all";
}) {
  const query = q.trim().toLowerCase();
  const shown = SERVICES.filter(
    (s) =>
      (provider === "all" || s.provider === provider) &&
      (!query ||
        [s.name, s.what, s.cat, s.az ?? "", s.gcp ?? "", s.aws ?? ""].some(
          (x) => x.toLowerCase().includes(query),
        )),
  );
  return (
    <>
      {CLOUD_CATEGORIES.map((c) => {
        const items = shown.filter((s) => s.cat === c.id);
        if (!items.length) return null;
        return (
          <div key={c.id} className="navgroup">
            <a
              className={`navcat navcat-link${current === `cat/${c.id}` ? " on" : ""}`}
              href={`#/cloud/cat/${c.id}`}
              title="Compare all services in this category"
            >
              {c.icon} {c.name} · compare
            </a>
            {items.map((s) => (
              <a
                key={s.id}
                href={`#/cloud/${s.id}`}
                className={`${s.id === current ? "on" : ""}${s.status === "retired" ? " dim" : ""}`}
              >
                <span
                  className={`navdot st-dot-${s.status}`}
                  title={STATUS[s.status].label}
                />
                {s.name.replace(/^(Amazon|AWS) /, "")}
                {s.deep && <span title="hands-on lab"> ⚙️</span>}
              </a>
            ))}
          </div>
        );
      })}
      {!shown.length && <div className="empty">No service matches “{q}”.</div>}
    </>
  );
}

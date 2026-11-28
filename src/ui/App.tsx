import { appIdentity } from "../app-identity";

const foundations = [
  {
    marker: "01",
    title: "Deterministic replay",
    detail: "The same canonical inputs and settings must produce the same ordered ledger.",
  },
  {
    marker: "02",
    title: "Decision receipts",
    detail: "Every result will expose its source observation, fill, fee, and exit reason.",
  },
  {
    marker: "03",
    title: "Local by design",
    detail: "Private imports stay in the browser; the public demonstration remains synthetic.",
  },
  {
    marker: "04",
    title: "Honest gaps",
    detail: "Missing data stays missing and appears as skipped, unresolved, or unfilled.",
  },
] as const;

const buildSequence = [
  ["Foundation", "active"],
  ["Canonical data", "next"],
  ["Replay engines", "queued"],
  ["Investigation desk", "planned"],
] as const;

export function App() {
  return (
    <div className="app-shell">
      <header className="masthead">
        <a className="brand" href="#top" aria-label="Backtest Trace home">
          <span className="brand-mark" aria-hidden="true">
            BT
          </span>
          <span>{appIdentity.name}</span>
        </a>
        <div className="window-chip">
          <span>Build window</span>
          <strong>28 Nov — 28 Dec 2026</strong>
        </div>
      </header>

      <main id="top">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow">Research workbench / foundation build</p>
            <h1 id="hero-title">{appIdentity.tagline}</h1>
            <p className="lede">
              {appIdentity.description} The first release will replay a NIFTY Iron Condor and a
              separate long-only EMA 20/50 strategy without hiding execution assumptions.
            </p>
            <div className="scope-note" role="note">
              <span className="scope-signal" aria-hidden="true" />
              <p>
                <strong>No performance claims yet.</strong> Strategy execution begins only after the
                canonical data and money contracts are executable and tested.
              </p>
            </div>
          </div>

          <aside className="build-card" aria-labelledby="build-sequence-title">
            <div className="card-heading">
              <p>Build sequence</p>
              <span>v0.1</span>
            </div>
            <h2 id="build-sequence-title">Trust before charts</h2>
            <ol>
              {buildSequence.map(([label, state], index) => (
                <li key={label} className={state === "active" ? "is-active" : undefined}>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <strong>{label}</strong>
                  <small>{state}</small>
                </li>
              ))}
            </ol>
          </aside>
        </section>

        <section className="foundation-grid" aria-labelledby="foundation-title">
          <div className="section-heading">
            <p className="eyebrow">Operating principles</p>
            <h2 id="foundation-title">What every future result must prove</h2>
          </div>
          <div className="principle-grid">
            {foundations.map((foundation) => (
              <article key={foundation.marker}>
                <span>{foundation.marker}</span>
                <h3>{foundation.title}</h3>
                <p>{foundation.detail}</p>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer>
        <span>Backtest Trace is a research tool, not investment advice.</span>
        <span>Foundation branch · no live trading</span>
      </footer>
    </div>
  );
}

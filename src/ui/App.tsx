// biome-ignore-all lint/a11y/noNoninteractiveTabindex: The horizontally scrollable audit ledger must be keyboard reachable.
import { type ReactNode, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { appIdentity } from "../app-identity";
import type { CanonicalDataset, EquityEmaRunResult, LedgerFill } from "../domain";
import { createSyntheticDemo } from "../fixtures";
import {
  createCoverageReport,
  type DatasetCoverageReport,
  validateAndNormalizeDataset,
} from "../import";
import {
  type CreateRunRecordInput,
  createRunHistory,
  exportAuditPackage,
  IndexedDbRunRecordStore,
  openRunHistoryDatabase,
  type RunRecordV1,
} from "../storage";
import {
  createReplayWorker,
  type IronCondorWorkerResult,
  WORKER_PROTOCOL_VERSION,
  type WorkerResponse,
} from "../worker";
import type { CoverageResponse } from "./coverage-worker";
import {
  type CondorSetup,
  condorSetupIssues,
  type EquitySetup,
  equityCoverageCount,
  equitySetupIssues,
  formatPaise,
  hasEquityCoverage,
  initialInvestigationState,
  investigationReducer,
  type Playbook,
  rupeesToPaise,
  selectedExpiryIssue,
  shouldAcceptResponse,
} from "./investigation";
import type { RecordWorkerResponse } from "./record-worker";

type ReplayResult = IronCondorWorkerResult | EquityEmaRunResult;
type DatasetOrigin = "synthetic" | "imported";
type OptionCoverageState = "checking" | "ready" | "missing" | "unavailable";
type ImportState =
  | { readonly status: "idle" | "valid" }
  | { readonly status: "reading" }
  | { readonly status: "rejected"; readonly message: string; readonly details: readonly string[] };

function demoFor(playbook: Playbook): CanonicalDataset {
  return createSyntheticDemo(playbook === "equity" ? "equity-ema-v1" : "iron-condor-lifecycle-v1");
}

function reportFor(dataset: CanonicalDataset): DatasetCoverageReport {
  const validation = validateAndNormalizeDataset(dataset);
  return createCoverageReport(dataset, validation.diagnostics);
}

function runId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `run-${Date.now()}`;
}

function downloadJson(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function Status({ kind, children }: { readonly kind: string; readonly children: ReactNode }) {
  return (
    <span className={`status status-${kind}`}>
      <span aria-hidden="true">{kind === "pass" || kind === "complete" ? "✓" : "◆"}</span>
      {children}
    </span>
  );
}

const TOUR_STORAGE_KEY = "backtest-trace:onboarding:v1";

const tourSteps = [
  {
    eyebrow: "Start with the purpose",
    title: "A backtest is a replay, not a prediction.",
    body: "Backtest Trace applies fixed rules to historical observations. It helps you inspect what the rules would have done; it does not forecast a trade or place an order.",
    note: "Every result stays tied to its data, assumptions, fills, fees, and exit reason.",
  },
  {
    eyebrow: "Choose one experiment",
    title: "Pick the playbook that matches the rule you want to study.",
    body: "Weekly and monthly Iron Condors are separate experiments. Equity EMA is a separate long-only strategy. Switching playbooks never blends their settings or results.",
    note: "Use the synthetic examples first. Import private data only after the workflow feels familiar.",
  },
  {
    eyebrow: "Check the evidence",
    title: "The dataset decides which questions can be answered.",
    body: "Coverage shows the dates, sessions, quotes, or bars available for the selected experiment. Missing observations stay missing—this tool never invents a quote or silently changes a strike.",
    note: "A warning may lead to a skipped or unresolved result. That is evidence, not a software failure.",
  },
  {
    eyebrow: "Run the rules",
    title: "Settings are inputs to the replay, not performance promises.",
    body: "For options, the profit target and stop loss are percentages of opening credit; brokerage and adverse slippage are modeled. For equities, allocation includes brokerage and fills use the observed next open without extra slippage.",
    note: "The Run replay button activates only when the selected data and required settings are valid.",
  },
  {
    eyebrow: "Read the receipt",
    title: "Reconcile the path before you trust the total.",
    body: "Start with the decision timeline, then inspect fills and fees, and finally reconcile gross P&L to net P&L. Save locally or export the audit package only after the evidence makes sense.",
    note: "Saved receipts remain in this browser profile. Export is the portable copy.",
  },
] as const;

function InfoNote({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <div className="info-note">
      <span className="info-note-mark" aria-hidden="true">
        i
      </span>
      <div>
        <strong>{title}</strong>
        <p>{children}</p>
      </div>
    </div>
  );
}

function GuidedTour({
  open,
  onDismiss,
}: {
  readonly open: boolean;
  readonly onDismiss: () => void;
}) {
  const [step, setStep] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const current = tourSteps[step] ?? tourSteps[0];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setStep(0);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open || !dialogRef.current?.open) return;
    globalThis.requestAnimationFrame?.(() => {
      const title = titleRef.current;
      if (title?.textContent === current.title) title.focus();
    });
  }, [open, current.title]);

  return (
    <dialog
      ref={dialogRef}
      className="tour-dialog"
      aria-labelledby="tour-title"
      aria-describedby="tour-description"
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
    >
      <div className="tour-progress" aria-live="polite">
        <span>
          Step {step + 1} of {tourSteps.length}
        </span>
        <div aria-hidden="true">
          {tourSteps.map((item, index) => (
            <span className={index <= step ? "is-complete" : undefined} key={item.title} />
          ))}
        </div>
      </div>
      <p className="kicker">{current.eyebrow}</p>
      <h2 id="tour-title" ref={titleRef} tabIndex={-1}>
        {current.title}
      </h2>
      <p id="tour-description">{current.body}</p>
      <div className="tour-note">
        <strong>Keep in mind</strong>
        <p>{current.note}</p>
      </div>
      <div className="tour-actions">
        <button className="text-action" type="button" onClick={onDismiss}>
          Skip tour
        </button>
        <div>
          {step > 0 && (
            <button type="button" onClick={() => setStep((currentStep) => currentStep - 1)}>
              Back
            </button>
          )}
          {step < tourSteps.length - 1 ? (
            <button
              className="primary-action"
              data-tour-primary
              type="button"
              onClick={() => setStep((currentStep) => currentStep + 1)}
            >
              Next
            </button>
          ) : (
            <button className="primary-action" data-tour-primary type="button" onClick={onDismiss}>
              Start exploring
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}

function FillTable({ fills }: { readonly fills: readonly LedgerFill[] }) {
  if (fills.length === 0) return <p className="empty-note">No modeled fills were created.</p>;
  return (
    <section
      aria-label="Modeled fill ledger. Scroll horizontally to inspect every column."
      className="table-wrap"
      tabIndex={0}
    >
      <table>
        <caption>Modeled fill ledger</caption>
        <thead>
          <tr>
            <th scope="col">Time</th>
            <th scope="col">Instrument</th>
            <th scope="col">Side</th>
            <th scope="col">Qty</th>
            <th scope="col">Fill</th>
            <th scope="col">Source quote</th>
            <th scope="col">Adjustment</th>
            <th scope="col">Gross cash</th>
            <th scope="col">Fee</th>
            <th scope="col">Net cash</th>
          </tr>
        </thead>
        <tbody>
          {fills.map((fill) => (
            <tr key={fill.orderId}>
              <td>{fill.observedAt.replace("T", " ")}</td>
              <td>{fill.instrumentId}</td>
              <td>{fill.side.toUpperCase()}</td>
              <td>{fill.quantity}</td>
              <td>{formatPaise(fill.fillPricePaise)}</td>
              <td>
                {fill.fillKind === "option"
                  ? `Bid ${formatPaise(fill.bidPaise)} / Ask ${formatPaise(fill.askPaise)}`
                  : formatPaise(fill.sourcePricePaise)}
              </td>
              <td>
                {fill.fillKind === "option"
                  ? `${fill.adverseBasisPoints.toString()} bps · tick ${formatPaise(fill.tickPaise)}${
                      fill.adjustmentClamped ? " · clamped" : ""
                    }`
                  : "Next open"}
              </td>
              <td>{formatPaise(fill.grossCashPaise)}</td>
              <td>{formatPaise(fill.brokeragePaise)}</td>
              <td>{formatPaise(fill.netCashPaise)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function CalendarResolution({
  label,
  value,
}: {
  readonly label: string;
  readonly value: IronCondorWorkerResult["sessions"]["entry"];
}) {
  return (
    <li>
      <time>{value.resolvedDate ?? value.targetDate}</time>
      <strong>{label}</strong>
      <span>
        {value.status.replaceAll("-", " ")} · target {value.targetDate}
        {value.rolled && value.resolvedDate ? ` · rolled to ${value.resolvedDate}` : ""}
        {value.status === "unknown-coverage" ? ` · blocked at ${value.blockingDate}` : ""}
      </span>
    </li>
  );
}

function SkipEvidence({
  items,
}: {
  readonly items: readonly {
    readonly snapshotId: string;
    readonly observedAt: string;
    readonly reason: string;
    readonly contractId?: string;
    readonly role?: string;
    readonly right?: string;
    readonly strikePaise?: bigint;
  }[];
}) {
  if (items.length === 0) return null;
  return (
    <details className="skip-evidence">
      <summary>{items.length} rejected observation(s)</summary>
      <ul>
        {items.map((item) => (
          <li key={`${item.snapshotId}:${item.reason}:${item.contractId ?? item.role ?? "basket"}`}>
            <time>{item.observedAt}</time> · {item.reason.replaceAll("_", " ")}
            {item.role ? ` · ${item.role}` : ""}
            {item.right && item.strikePaise !== undefined
              ? ` · expected ${formatPaise(item.strikePaise)} ${item.right}`
              : ""}
            {item.contractId ? ` · ${item.contractId}` : ""}
          </li>
        ))}
      </ul>
    </details>
  );
}

export function CondorResult({ result }: { readonly result: IronCondorWorkerResult }) {
  const entry = result.entry;
  const exit = result.exit;
  const fills =
    exit?.status === "closed" ? exit.fills : entry.status === "opened" ? entry.opening.fills : [];
  const outcome = exit?.status ?? entry.status;
  return (
    <div className="result-stack">
      <div className="result-heading">
        <div>
          <p className="kicker">Single-expiry options receipt</p>
          <h3>{result.settings.series === "weekly" ? "Weekly" : "Monthly"} Iron Condor</h3>
        </div>
        <Status kind={outcome === "closed" ? "complete" : outcome}>{outcome}</Status>
      </div>
      <p className="receipt-scope">
        This receipt evaluates one selected expiry. Multi-expiry cohort orchestration is not
        available yet.
      </p>
      <dl className="metric-grid">
        <div>
          <dt>Entry session</dt>
          <dd>{result.sessions.entry.resolvedDate ?? "Unavailable"}</dd>
        </div>
        <div>
          <dt>Exit session</dt>
          <dd>
            {result.sessions.exit.resolvedDate
              ? `Scheduled ${result.sessions.exit.resolvedDate}`
              : "Unavailable"}
          </dd>
        </div>
        <div>
          <dt>Initial credit</dt>
          <dd>{entry.status === "opened" ? formatPaise(entry.initialGrossCreditPaise) : "—"}</dd>
        </div>
        <div>
          <dt>Net P&amp;L</dt>
          <dd>{exit?.status === "closed" ? formatPaise(exit.netPnlPaise) : "—"}</dd>
        </div>
        <div>
          <dt>Submitted target</dt>
          <dd>{result.settings.profitTargetPercent}% of gross credit</dd>
        </div>
        <div>
          <dt>Submitted stop</dt>
          <dd>{result.settings.stopLossPercent}% of gross credit</dd>
        </div>
      </dl>
      {entry.status === "blocked" && (
        <div className="state-panel" role="alert">
          <h4>Run blocked</h4>
          <p>{entry.issues.map((issue) => issue.message).join(" ")}</p>
        </div>
      )}
      {entry.status === "skipped" && (
        <div className="state-panel">
          <h4>No trade opened</h4>
          <p>{entry.reason.replaceAll("_", " ")}. No missing quote was invented.</p>
          <SkipEvidence items={entry.candidateSkips} />
        </div>
      )}
      {entry.status === "opened" && !exit && (
        <div className="state-panel" role="status">
          <h4>Position remains open</h4>
          <p>The replay is incomplete because no exit decision was produced.</p>
        </div>
      )}
      {entry.status === "opened" && entry.candidateSkips.length > 0 && (
        <div className="decision-evidence">
          <strong>Earlier entry candidates</strong>
          <SkipEvidence items={entry.candidateSkips} />
        </div>
      )}
      {exit?.status === "unresolved" && (
        <div className="state-panel" role="alert">
          <h4>Position unresolved</h4>
          <p>
            {exit.reason.replaceAll("_", " ")}. This receipt evaluates only the selected expiry;
            multi-expiry cohort orchestration is not available yet.
          </p>
          <SkipEvidence items={exit.candidateSkips} />
        </div>
      )}
      {exit?.status === "closed" && (
        <div className="reconciliation">
          <div>
            <span>Gross P&amp;L</span>
            <strong>{formatPaise(exit.grossPnlPaise)}</strong>
          </div>
          <div>
            <span>Brokerage</span>
            <strong>−{formatPaise(exit.brokeragePaise)}</strong>
          </div>
          <div>
            <span>Net P&amp;L</span>
            <strong>{formatPaise(exit.netPnlPaise)}</strong>
          </div>
          <p>Exit reason: {exit.reasons.join(" + ")}</p>
        </div>
      )}
      {exit?.status === "closed" && exit.candidateSkips.length > 0 && (
        <div className="decision-evidence">
          <strong>Earlier exit candidates</strong>
          <SkipEvidence items={exit.candidateSkips} />
        </div>
      )}
      <section className="event-trail" aria-labelledby="condor-events-title">
        <h4 id="condor-events-title">Decision timeline</h4>
        <ol>
          <CalendarResolution label="Entry session" value={result.sessions.entry} />
          {entry.status === "opened" && (
            <li>
              <time>{entry.entryObservedAt}</time>
              <strong>Four-leg basket opened</strong>
              <span>
                ATM {formatPaise(entry.atmStrikePaise)} ·{" "}
                {entry.selectedLegs
                  .map((leg) => `${leg.role} ${formatPaise(leg.strikePaise)} (${leg.contractId})`)
                  .join(" · ")}
              </span>
            </li>
          )}
          {exit && (
            <li>
              <time>{exit.status === "closed" ? exit.observedAt : "Unresolved"}</time>
              <strong>{exit.status === "closed" ? "Basket closed" : "Exit unresolved"}</strong>
              <span>
                {exit.status === "closed"
                  ? exit.reasons.join(" + ")
                  : exit.reason.replaceAll("_", " ")}
              </span>
            </li>
          )}
          <CalendarResolution label="Exit session" value={result.sessions.exit} />
        </ol>
      </section>
      <FillTable fills={fills} />
    </div>
  );
}

export function EquityResult({ result }: { readonly result: EquityEmaRunResult }) {
  if (result.status === "blocked") {
    return (
      <div className="state-panel" role="alert">
        <h3>Equity replay blocked</h3>
        <p>{result.reason.replaceAll("_", " ")}</p>
      </div>
    );
  }
  return (
    <div className="result-stack">
      <div className="result-heading">
        <div>
          <p className="kicker">Equity crossover receipt</p>
          <h3>{result.symbol} · EMA 20/50</h3>
        </div>
        <Status kind="complete">complete</Status>
      </div>
      <dl className="metric-grid">
        <div>
          <dt>Execution interval</dt>
          <dd>{result.interval}</dd>
        </div>
        <div>
          <dt>Completed trades</dt>
          <dd>{result.completedTrades.length}</dd>
        </div>
        <div>
          <dt>Unfilled signals</dt>
          <dd>{result.signals.filter((signal) => signal.status === "unfilled").length}</dd>
        </div>
        <div>
          <dt>Realized net P&amp;L</dt>
          <dd>{formatPaise(result.realizedNetPnlPaise)}</dd>
        </div>
        <div>
          <dt>Submitted allocation</dt>
          <dd>{formatPaise(result.allocationPaise)}</dd>
        </div>
      </dl>
      {result.fills.length === 0 && (
        <div className="state-panel">
          <h4>No modeled trades</h4>
          <p>The strategy found no executable crossover in the supplied coverage.</p>
        </div>
      )}
      {result.openPosition && (
        <div className="state-panel" role="status">
          <h4>Position remains open</h4>
          <p>
            {result.openPosition.quantity} share(s) remain open because no bearish crossover filled
            inside the supplied coverage.
          </p>
        </div>
      )}
      <section className="event-trail" aria-labelledby="equity-events-title">
        <h4 id="equity-events-title">Signal timeline</h4>
        {result.signals.length === 0 ? (
          <p className="empty-note">No crossover signals were observed.</p>
        ) : (
          <ol>
            {result.signals.map((signal) => (
              <li key={`${signal.signalBarId}:${signal.kind}`}>
                <time>{signal.signalCloseTime}</time>
                <strong>
                  {signal.kind === "enter-long" ? "Bullish crossover" : "Bearish crossover"}
                </strong>
                <span>
                  {signal.status}
                  {signal.reason ? ` · ${signal.reason.replaceAll("_", " ")}` : ""}
                </span>
                <span>
                  EMA 20: {signal.previousEma20.toFixed(4)} → {signal.currentEma20.toFixed(4)} · EMA
                  50: {signal.previousEma50.toFixed(4)} → {signal.currentEma50.toFixed(4)}
                </span>
                <span>
                  Expected fill:{" "}
                  {signal.status === "ignored"
                    ? "Not applicable"
                    : (signal.expectedFillTime ?? "No later open in coverage")}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
      <FillTable fills={result.fills} />
    </div>
  );
}

function replayResultFromRecord(record: RunRecordV1): ReplayResult {
  // Records are validated on save and on every IndexedDB read. This projection
  // restores the strategy-specific view without needing the private dataset.
  return record.receipt.result as unknown as ReplayResult;
}

export function App() {
  const initialDataset = useMemo(() => demoFor("weekly"), []);
  const initialReport = useMemo(() => reportFor(initialDataset), [initialDataset]);
  const [playbook, setPlaybook] = useState<Playbook>("weekly");
  const [dataset, setDataset] = useState(initialDataset);
  const [report, setReport] = useState(initialReport);
  const reportRef = useRef(initialReport);
  const [datasetOrigin, setDatasetOrigin] = useState<DatasetOrigin>("synthetic");
  const [importState, setImportState] = useState<ImportState>({ status: "idle" });
  const [datasetLabel, setDatasetLabel] = useState("Synthetic NIFTY lifecycle");
  const [condorDrafts, setCondorDrafts] = useState<
    Readonly<Record<"weekly" | "monthly", CondorSetup>>
  >({
    weekly: {
      expiryDate: "2026-01-20",
      series: "weekly",
      profitTargetPercent: "",
      stopLossPercent: "",
    },
    monthly: {
      expiryDate: "",
      series: "monthly",
      profitTargetPercent: "",
      stopLossPercent: "",
    },
  });
  const [equity, setEquity] = useState<EquitySetup>({
    symbol: "SYNTH",
    interval: "1d",
    allocationRupees: "10000",
  });
  const [state, dispatch] = useReducer(investigationReducer, initialInvestigationState);
  const [result, setResult] = useState<ReplayResult>();
  const [record, setRecord] = useState<RunRecordV1>();
  const [notice, setNotice] = useState("Choose a playbook, inspect coverage, then run a replay.");
  const [receiptStale, setReceiptStale] = useState(false);
  const [history, setHistory] = useState<readonly RunRecordV1[]>([]);
  const [historyError, setHistoryError] = useState<string>();
  const [selectedHistory, setSelectedHistory] = useState<RunRecordV1>();
  const [optionCoverage, setOptionCoverage] = useState<OptionCoverageState>("checking");
  const [tourOpen, setTourOpen] = useState(false);
  const workerRef = useRef<Worker | undefined>(undefined);
  const recordWorkerRef = useRef<Worker | undefined>(undefined);
  const coverageWorkerRef = useRef<Worker | undefined>(undefined);
  const activeRequestRef = useRef<string | undefined>(undefined);
  const activeRequestKindRef = useRef<"import" | "replay" | undefined>(undefined);
  const importReadRef = useRef<string | undefined>(undefined);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const tourButtonRef = useRef<HTMLButtonElement>(null);
  const condor = condorDrafts[playbook === "monthly" ? "monthly" : "weekly"];
  const baseIssues = playbook === "equity" ? equitySetupIssues(equity) : condorSetupIssues(condor);
  const equityCoverage = useMemo(
    () =>
      playbook === "equity" && equity.symbol.trim() && equity.interval
        ? hasEquityCoverage(dataset, equity.symbol, equity.interval)
        : false,
    [dataset, playbook, equity.symbol, equity.interval],
  );
  const selectedEquityBars = useMemo(
    () => equityCoverageCount(dataset, equity.symbol, equity.interval),
    [dataset, equity.symbol, equity.interval],
  );
  const streamIssues =
    playbook === "equity" && !baseIssues.symbol && !baseIssues.interval && !equityCoverage
      ? {
          ...baseIssues,
          coverage:
            selectedEquityBars === 0
              ? "No bars match this symbol and interval."
              : `Only ${selectedEquityBars} matching bars are available; EMA 20/50 needs at least 51 for a first decision.`,
        }
      : baseIssues;
  const expiryIssue =
    playbook === "equity" || baseIssues.expiryDate
      ? undefined
      : selectedExpiryIssue(dataset, condor.expiryDate);
  const issues = expiryIssue ? { ...streamIssues, expiryDate: expiryIssue } : streamIssues;
  const canRun =
    Object.keys(issues).length === 0 &&
    state.run.status !== "running" &&
    importState.status !== "reading" &&
    importState.status !== "rejected";

  // History is browser-local and intentionally loaded only when the desk mounts.
  // biome-ignore lint/correctness/useExhaustiveDependencies: mount-only persistence discovery
  useEffect(() => {
    void refreshHistory();
  }, []);

  useEffect(() => {
    try {
      if (globalThis.localStorage?.getItem(TOUR_STORAGE_KEY) !== "complete") {
        setTourOpen(true);
      }
    } catch {
      setTourOpen(true);
    }
  }, []);

  useEffect(() => {
    coverageWorkerRef.current?.terminate();
    coverageWorkerRef.current = undefined;
    if (playbook === "equity") return;
    setOptionCoverage("checking");
    const requestId = runId();
    let worker: Worker;
    try {
      worker = new Worker(new URL("./coverage-worker.ts", import.meta.url), {
        name: "backtest-trace-entry-readiness",
        type: "module",
      });
      coverageWorkerRef.current = worker;
      worker.onmessage = (event: MessageEvent<CoverageResponse>) => {
        if (coverageWorkerRef.current !== worker || event.data.requestId !== requestId) return;
        worker.terminate();
        coverageWorkerRef.current = undefined;
        setOptionCoverage(event.data.entryReady ? "ready" : "missing");
      };
      worker.onerror = () => {
        if (coverageWorkerRef.current !== worker) return;
        worker.terminate();
        coverageWorkerRef.current = undefined;
        setOptionCoverage("unavailable");
      };
      worker.postMessage({
        requestId,
        dataset,
        series: condor.series,
        expiryDate: condor.expiryDate,
      });
    } catch {
      setOptionCoverage("unavailable");
      return;
    }
    return () => {
      if (coverageWorkerRef.current === worker) coverageWorkerRef.current = undefined;
      worker.terminate();
    };
  }, [dataset, playbook, condor.series, condor.expiryDate]);

  function resetResult(): void {
    setResult(undefined);
    setRecord(undefined);
    dispatch({ type: "reset" });
    setReceiptStale(false);
  }

  function setCondor(next: CondorSetup): void {
    setCondorDrafts((current) => ({ ...current, [next.series]: next }));
  }

  function cancelActiveRequest(releaseImport = true): void {
    workerRef.current?.terminate();
    recordWorkerRef.current?.terminate();
    workerRef.current = undefined;
    recordWorkerRef.current = undefined;
    activeRequestRef.current = undefined;
    activeRequestKindRef.current = undefined;
    importReadRef.current = undefined;
    if (releaseImport) {
      setImportState((current) =>
        current.status === "reading"
          ? { status: datasetOrigin === "imported" ? "valid" : "idle" }
          : current,
      );
    }
  }

  function invalidateReceipt(
    message = "Settings changed. Run again before saving or exporting.",
  ): void {
    if (!result) return;
    setReceiptStale(true);
    setRecord(undefined);
    setNotice(message);
  }

  function choosePlaybook(next: Playbook): void {
    if (next === playbook) return;
    cancelActiveRequest();
    importReadRef.current = undefined;
    setPlaybook(next);
    if (datasetOrigin === "synthetic") {
      const nextDataset = demoFor(next);
      const nextReport = reportFor(nextDataset);
      setDataset(nextDataset);
      setReport(nextReport);
      reportRef.current = nextReport;
      setDatasetLabel(next === "equity" ? "Synthetic EMA crossover" : "Synthetic NIFTY lifecycle");
    }
    resetResult();
    setNotice(`${next === "equity" ? "Equity" : `${next} options`} workspace selected.`);
  }

  function loadSyntheticDemo(): void {
    cancelActiveRequest(false);
    importReadRef.current = undefined;
    const nextDataset = demoFor(playbook);
    const nextReport = reportFor(nextDataset);
    setDataset(nextDataset);
    setReport(nextReport);
    reportRef.current = nextReport;
    setDatasetOrigin("synthetic");
    setImportState({ status: "idle" });
    setDatasetLabel(
      playbook === "equity" ? "Synthetic EMA crossover" : "Synthetic NIFTY lifecycle",
    );
    if (fileInputRef.current) fileInputRef.current.value = "";
    resetResult();
    setNotice("Project-owned synthetic demonstration loaded.");
  }

  function dismissTour(): void {
    try {
      globalThis.localStorage?.setItem(TOUR_STORAGE_KEY, "complete");
    } catch {
      // The tour remains dismissible when browser storage is unavailable.
    }
    setTourOpen(false);
    globalThis.setTimeout(() => tourButtonRef.current?.focus(), 0);
  }

  function prepareGuidedExample(): void {
    cancelActiveRequest(false);
    importReadRef.current = undefined;
    const nextDataset = demoFor("weekly");
    const nextReport = reportFor(nextDataset);
    setPlaybook("weekly");
    setDataset(nextDataset);
    setReport(nextReport);
    reportRef.current = nextReport;
    setDatasetOrigin("synthetic");
    setImportState({ status: "idle" });
    setDatasetLabel("Synthetic NIFTY lifecycle");
    if (fileInputRef.current) fileInputRef.current.value = "";
    resetResult();
    setCondorDrafts((current) => ({
      ...current,
      weekly: {
        ...current.weekly,
        expiryDate: "2026-01-20",
        profitTargetPercent: "",
        stopLossPercent: "",
      },
    }));
    setNotice(
      "Guided weekly example prepared. Enter your profit target and stop loss, then run the replay.",
    );
    globalThis.requestAnimationFrame?.(() => {
      document.querySelector("#investigation")?.scrollIntoView();
      document.querySelector<HTMLInputElement>("#condor-expiry")?.focus();
    });
  }

  function acceptResponse(message: WorkerResponse): void {
    if (!shouldAcceptResponse(activeRequestRef.current, message.requestId)) return;
    if (message.type === "progress") {
      dispatch({ type: "worker-progress", phase: message.phase });
      if (message.report) {
        setReport(message.report);
        reportRef.current = message.report;
      }
      return;
    }
    workerRef.current?.terminate();
    workerRef.current = undefined;
    if (message.type === "failure") {
      dispatch({ type: "worker-failure", message: message.message });
      if (activeRequestKindRef.current === "import") {
        setImportState({
          status: "rejected",
          message: message.message,
          details: message.issues?.map((issue) => `${issue.path}: ${issue.message}`) ?? [],
        });
      }
      activeRequestRef.current = undefined;
      activeRequestKindRef.current = undefined;
      setNotice(message.message);
      return;
    }
    if (message.kind === "import-canonical-json") {
      setDataset(message.result.dataset);
      setReport(message.result.report);
      reportRef.current = message.result.report;
      setDatasetLabel("Local canonical JSON · kept in this browser session");
      setDatasetOrigin("imported");
      setImportState({ status: "valid" });
      resetResult();
      setNotice("Local file validated. Raw market data was not saved to history.");
      activeRequestRef.current = undefined;
      activeRequestKindRef.current = undefined;
      return;
    }
    dispatch({ type: "worker-progress", phase: "summarizing" });
    setResult(message.result);
    const common = {
      runId: runId(),
      savedAt: new Date().toISOString(),
      engineVersion: "0.1.0",
      dataset,
      coverage: reportRef.current,
    } as const;
    let recordInput: CreateRunRecordInput | undefined;
    if (message.kind === "run-equity-ema" && message.result.status === "completed") {
      recordInput = {
        ...common,
        strategy: "equity-ema",
        configuration: {
          symbol: equity.symbol.trim(),
          interval: equity.interval,
          allocationPaise: rupeesToPaise(equity.allocationRupees) ?? 0n,
        },
        result: message.result,
      };
    } else if (message.kind === "run-iron-condor") {
      recordInput = {
        ...common,
        strategy: "iron-condor",
        configuration: message.result.settings,
        result: message.result,
      };
    }
    activeRequestRef.current = undefined;
    activeRequestKindRef.current = undefined;
    buildRecord(recordInput);
  }

  function buildRecord(input: CreateRunRecordInput | undefined): void {
    if (!input) {
      setRecord(undefined);
      dispatch({ type: "complete" });
      setNotice("Replay complete, but no portable receipt is available for this state.");
      return;
    }
    try {
      const worker = new Worker(new URL("./record-worker.ts", import.meta.url), {
        name: "backtest-trace-receipt",
        type: "module",
      });
      recordWorkerRef.current = worker;
      worker.onmessage = (event: MessageEvent<RecordWorkerResponse>) => {
        if (recordWorkerRef.current !== worker) return;
        worker.terminate();
        recordWorkerRef.current = undefined;
        if (event.data.type === "success") {
          setRecord(event.data.record);
          setNotice("Replay complete. Inspect the receipt before saving or exporting it.");
        } else {
          setRecord(undefined);
          setNotice(event.data.message);
        }
        dispatch({ type: "complete" });
      };
      worker.onerror = () => {
        if (recordWorkerRef.current !== worker) return;
        worker.terminate();
        recordWorkerRef.current = undefined;
        setRecord(undefined);
        dispatch({ type: "complete" });
        setNotice("The audit receipt worker stopped unexpectedly.");
      };
      worker.postMessage(input);
    } catch (error) {
      setRecord(undefined);
      dispatch({ type: "complete" });
      setNotice(
        error instanceof Error ? error.message : "The audit receipt worker could not start.",
      );
    }
  }

  function startWorker(
    request: { readonly requestId: string } & Record<string, unknown>,
    kind: "import" | "replay",
  ): void {
    cancelActiveRequest(false);
    try {
      const worker = createReplayWorker();
      workerRef.current = worker;
      activeRequestRef.current = request.requestId;
      activeRequestKindRef.current = kind;
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => acceptResponse(event.data);
      worker.onerror = () => {
        worker.terminate();
        workerRef.current = undefined;
        activeRequestRef.current = undefined;
        activeRequestKindRef.current = undefined;
        const message = `${kind === "import" ? "Import" : "Replay"} worker stopped unexpectedly.`;
        if (kind === "import") {
          setImportState({ status: "rejected", message, details: [] });
        }
        dispatch({ type: "worker-failure", message });
        setNotice(message);
      };
      worker.postMessage(request);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "The browser worker could not start.";
      activeRequestRef.current = undefined;
      activeRequestKindRef.current = undefined;
      if (kind === "import") {
        setImportState({ status: "rejected", message, details: [] });
      }
      dispatch({ type: "worker-failure", message });
      setNotice(message);
    }
  }

  function runReplay(): void {
    if (!canRun) return;
    resetResult();
    dispatch({ type: "worker-progress", phase: "validating" });
    const requestId = runId();
    if (playbook === "equity") {
      const allocationPaise = rupeesToPaise(equity.allocationRupees);
      if (allocationPaise === undefined) {
        dispatch({ type: "worker-failure", message: "Enter a valid positive rupee allocation." });
        return;
      }
      startWorker(
        {
          protocolVersion: WORKER_PROTOCOL_VERSION,
          requestId,
          kind: "run-equity-ema",
          payload: {
            dataset,
            settings: {
              symbol: equity.symbol.trim(),
              interval: equity.interval,
              allocationPaise,
            },
          },
        },
        "replay",
      );
    } else {
      startWorker(
        {
          protocolVersion: WORKER_PROTOCOL_VERSION,
          requestId,
          kind: "run-iron-condor",
          payload: { dataset, settings: condor },
        },
        "replay",
      );
    }
  }

  async function importFile(file: File | undefined): Promise<void> {
    if (!file) return;
    const requestId = runId();
    cancelActiveRequest();
    importReadRef.current = requestId;
    setImportState({ status: "reading" });
    resetResult();
    setNotice("Reading the selected file locally.");
    try {
      const fileText = await file.text();
      if (importReadRef.current !== requestId) return;
      startWorker(
        {
          protocolVersion: WORKER_PROTOCOL_VERSION,
          requestId,
          kind: "import-canonical-json",
          payload: { format: "backtest-trace/canonical-json@1", text: fileText },
        },
        "import",
      );
    } catch (error) {
      if (importReadRef.current !== requestId) return;
      const message =
        error instanceof Error ? error.message : "The selected file could not be read.";
      setImportState({ status: "rejected", message, details: [] });
      dispatch({ type: "worker-failure", message });
      setNotice(message);
    }
  }

  function cancelReplay(): void {
    cancelActiveRequest();
    setResult(undefined);
    setRecord(undefined);
    setReceiptStale(false);
    dispatch({ type: "cancelled" });
    setNotice("Replay cancelled. No partial result was saved.");
  }

  async function saveLocally(): Promise<void> {
    if (!record) return;
    try {
      const database = await openRunHistoryDatabase();
      const store = new IndexedDbRunRecordStore(database);
      try {
        await createRunHistory(store).save(record);
      } finally {
        store.close();
      }
      await refreshHistory();
      setNotice("Run saved locally in this browser profile.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Local history could not be opened.");
    }
  }

  async function refreshHistory(): Promise<void> {
    try {
      const database = await openRunHistoryDatabase();
      const store = new IndexedDbRunRecordStore(database);
      try {
        setHistory(await createRunHistory(store).list());
      } finally {
        store.close();
      }
      setHistoryError(undefined);
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : "Local history could not be read.");
    }
  }

  async function deleteSaved(runIdToDelete: string): Promise<void> {
    try {
      const database = await openRunHistoryDatabase();
      const store = new IndexedDbRunRecordStore(database);
      try {
        await createRunHistory(store).delete(runIdToDelete);
      } finally {
        store.close();
      }
      if (selectedHistory?.runId === runIdToDelete) setSelectedHistory(undefined);
      await refreshHistory();
      setNotice("Saved receipt deleted from this browser profile.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The saved receipt could not be deleted.");
    }
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#investigation">
        Skip to investigation desk
      </a>
      <header className="masthead">
        <a className="brand" href="#top" aria-label="Backtest Trace home">
          <span className="brand-mark" aria-hidden="true">
            BT
          </span>
          <span>{appIdentity.name}</span>
        </a>
        <nav className="desk-nav" aria-label="Investigation sections">
          <a href="#investigation">Setup</a>
          <a href="#quality">Validate</a>
          <a href="#results">Receipt</a>
          <a href="#history">Saved</a>
        </nav>
        <button
          ref={tourButtonRef}
          className="tour-trigger"
          type="button"
          onClick={() => setTourOpen(true)}
        >
          Take a guided tour
        </button>
      </header>
      <main id="top">
        <section className="desk-intro" aria-labelledby="desk-title">
          <div className="intro-copy">
            <p className="eyebrow">Explainable strategy research</p>
            <h1 id="desk-title">Understand every decision in your backtest.</h1>
            <p className="intro-lede">
              Replay one mechanical strategy against known data, see why it entered or skipped, and
              reconcile every modeled fill, fee, and exit—without connecting a broker.
            </p>
            <div className="intro-actions">
              <button className="primary-action" type="button" onClick={prepareGuidedExample}>
                Prepare the sample case
              </button>
              <a href="#how-it-works">See how it works</a>
            </div>
          </div>
          <aside className="research-brief" aria-label="Current research boundary">
            <p className="kicker">Current workspace</p>
            <strong>
              {playbook === "equity" ? "Equity EMA 20/50" : `${playbook} Iron Condor`}
            </strong>
            <dl>
              <div>
                <dt>Data</dt>
                <dd>{datasetOrigin === "synthetic" ? "Synthetic demo" : "Local import"}</dd>
              </div>
              <div>
                <dt>Execution</dt>
                <dd>Modeled only</dd>
              </div>
              <div>
                <dt>Privacy</dt>
                <dd>Browser-local</dd>
              </div>
            </dl>
            <Status kind="neutral">Not investment advice</Status>
          </aside>
        </section>
        <section className="journey-overview" id="how-it-works" aria-labelledby="journey-title">
          <div className="journey-heading">
            <p className="kicker">How Backtest Trace works</p>
            <h2 id="journey-title">Four checkpoints from rule to receipt</h2>
            <p>
              A trustworthy result is more than a P&amp;L number. Follow the evidence in this order.
            </p>
          </div>
          <ol className="journey-steps">
            <li>
              <span>01</span>
              <strong>Choose the experiment</strong>
              <p>Select one playbook and define the rule inputs you want to replay.</p>
            </li>
            <li>
              <span>02</span>
              <strong>Validate the evidence</strong>
              <p>Confirm the dataset covers the sessions, quotes, or bars the rule needs.</p>
            </li>
            <li>
              <span>03</span>
              <strong>Run and investigate</strong>
              <p>Inspect the ordered decisions before looking at the final performance total.</p>
            </li>
            <li>
              <span>04</span>
              <strong>Keep the receipt</strong>
              <p>Save locally or export a portable audit package after reconciliation.</p>
            </li>
          </ol>
        </section>
        <section className="workbench" id="investigation" aria-labelledby="workbench-title">
          <div className="workbench-title">
            <div>
              <p className="kicker">01 · Setup</p>
              <h2 id="workbench-title">Build a replay case</h2>
              <p className="section-intro">
                Pick one rule set, confirm its data, then complete only the inputs that change the
                replay.
              </p>
            </div>
            <p aria-live="polite" className="live-notice">
              {notice}
            </p>
          </div>
          <fieldset className="playbook-tabs">
            <legend className="sr-only">Playbook workspace</legend>
            {(
              [
                ["weekly", "Weekly options"],
                ["monthly", "Monthly options"],
                ["equity", "Equity EMA"],
              ] as const
            ).map(([value, label]) => (
              <button
                className={playbook === value ? "is-selected" : undefined}
                type="button"
                key={value}
                aria-pressed={playbook === value}
                onClick={() => choosePlaybook(value)}
              >
                <span>{label}</span>
                <small>{value === "equity" ? "20 / 50 long-only" : "14 DTE → 4 DTE"}</small>
              </button>
            ))}
          </fieldset>
          <div className="strategy-explainer" role="note">
            <div>
              <span className="strategy-number" aria-hidden="true">
                {playbook === "equity" ? "EMA" : "4L"}
              </span>
              <div>
                <strong>What this playbook does</strong>
                <p>
                  {playbook === "equity"
                    ? "Buys after EMA 20 crosses above EMA 50, then returns to cash after the bearish crossover. Orders fill only at the exact next expected bar open."
                    : "Builds one defined-risk NIFTY Iron Condor at the resolved 14-DTE session and closes on target, stop, or the resolved 4-DTE schedule."}
                </p>
              </div>
            </div>
            <details>
              <summary>Show the fixed assumptions</summary>
              <p>
                {playbook === "equity"
                  ? "Long-only, whole-share sizing, ₹20 per filled order, raw unadjusted OHLC, and no substitute fill when the expected next bar is missing."
                  : "One historical lot, strikes 400 points from ATM with 100-point wings, 0.5% adverse slippage, ₹20 per filled leg order, and no overlapping position."}
              </p>
            </details>
          </div>
          <div className="setup-grid">
            <section className="panel data-panel" aria-labelledby="data-title">
              <div className="panel-heading">
                <p className="kicker">Data</p>
                <Status kind={importState.status === "rejected" ? "failed" : "pass"}>
                  {importState.status === "reading"
                    ? "reading"
                    : importState.status === "rejected"
                      ? "rejected"
                      : "validated"}
                </Status>
              </div>
              <h3 id="data-title">{datasetLabel}</h3>
              <p className="microcopy">
                Private imports stay in this browser and are never uploaded.
              </p>
              <InfoNote title="Why this matters">
                {playbook === "equity"
                  ? "The replay can only use bars in this dataset. A missing expected next open becomes an unfilled signal; it is never replaced with a later or guessed price."
                  : "The replay can only use observations in this dataset. It may keep searching for a complete entry until the cutoff; a required gap can still produce a skipped entry or unresolved exit, never a guessed quote."}
              </InfoNote>
              <label className="file-control">
                <span>Import canonical JSON</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  disabled={importState.status === "reading" || state.run.status === "running"}
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    void importFile(file);
                  }}
                />
              </label>
              <button className="secondary-action" type="button" onClick={loadSyntheticDemo}>
                Load synthetic demo
              </button>
              {importState.status === "rejected" && (
                <div className="import-error" role="alert">
                  <strong>Import rejected</strong>
                  <p>{importState.message}</p>
                  {importState.details.length > 0 && (
                    <ul>
                      {importState.details.map((detail) => (
                        <li key={detail}>{detail}</li>
                      ))}
                    </ul>
                  )}
                  <p>Load the synthetic demo or choose a valid canonical file before replaying.</p>
                </div>
              )}
              <dl className="coverage-mini">
                <div>
                  <dt>Covered</dt>
                  <dd>
                    {report.coverage.from}
                    <br />
                    {report.coverage.through}
                  </dd>
                </div>
                <div>
                  <dt>Sessions</dt>
                  <dd>
                    {report.counts.openSessions} open
                    <br />
                    {report.counts.closedSessions} closed
                  </dd>
                </div>
                <div>
                  <dt>{playbook === "equity" ? "Equity bars" : "Option snapshots"}</dt>
                  <dd>
                    {playbook === "equity"
                      ? report.counts.equityBars
                      : report.counts.optionSnapshots}
                  </dd>
                </div>
              </dl>
            </section>
            <section className="panel settings-panel" aria-labelledby="settings-title">
              <div className="panel-heading">
                <p className="kicker">Run settings</p>
                <span>Required fields</span>
              </div>
              <h3 id="settings-title">
                {playbook === "equity" ? "EMA 20/50" : `${condor.series} Iron Condor`}
              </h3>
              <InfoNote title="What changes here">
                {playbook === "equity"
                  ? "Choose the stream to evaluate and the cash available for whole-share sizing. The EMA periods and long-only rule stay fixed."
                  : "Choose the contract expiry and the two gross-P&L thresholds. Strike distance, wings, entry timing, exit schedule, slippage, and brokerage stay fixed."}
              </InfoNote>
              {playbook === "equity" ? (
                <div className="field-grid">
                  <div className="field">
                    <label htmlFor="equity-symbol">Symbol</label>
                    <input
                      id="equity-symbol"
                      value={equity.symbol}
                      disabled={state.run.status === "running"}
                      onChange={(event) => {
                        invalidateReceipt();
                        setEquity({ ...equity, symbol: event.target.value });
                      }}
                      aria-describedby={`symbol-hint${issues.symbol ? " symbol-error" : ""}`}
                    />
                    <small className="field-hint" id="symbol-hint">
                      Must exactly match the imported bar symbol.
                    </small>
                    {issues.symbol && (
                      <small className="field-error" id="symbol-error">
                        {issues.symbol}
                      </small>
                    )}
                  </div>
                  <div className="field">
                    <label htmlFor="equity-interval">Execution interval</label>
                    <select
                      id="equity-interval"
                      value={equity.interval}
                      disabled={state.run.status === "running"}
                      onChange={(event) => {
                        invalidateReceipt();
                        setEquity({ ...equity, interval: event.target.value });
                      }}
                      aria-describedby="interval-hint"
                    >
                      <option value="5m">5 minutes</option>
                      <option value="15m">15 minutes</option>
                      <option value="1h">1 hour</option>
                      <option value="1d">Daily</option>
                    </select>
                    <small className="field-hint" id="interval-hint">
                      Signals use completed bars at this interval.
                    </small>
                  </div>
                  <div className="field">
                    <label htmlFor="equity-allocation">Allocation (₹)</label>
                    <input
                      id="equity-allocation"
                      inputMode="decimal"
                      value={equity.allocationRupees}
                      disabled={state.run.status === "running"}
                      onChange={(event) => {
                        invalidateReceipt();
                        setEquity({ ...equity, allocationRupees: event.target.value });
                      }}
                      aria-describedby={`allocation-hint${issues.allocationRupees ? " allocation-error" : ""}`}
                    />
                    <small className="field-hint" id="allocation-hint">
                      Caps entry cost plus ₹20 brokerage; only whole shares are bought.
                    </small>
                    {issues.allocationRupees && (
                      <small className="field-error" id="allocation-error">
                        {issues.allocationRupees}
                      </small>
                    )}
                  </div>
                  {issues.coverage && (
                    <small className="field-error field-error-wide" id="coverage-error">
                      {issues.coverage} Choose a covered stream or import matching data.
                    </small>
                  )}
                </div>
              ) : (
                <div className="field-grid">
                  <div className="field">
                    <label htmlFor="condor-expiry">Expiry date</label>
                    <input
                      id="condor-expiry"
                      type="date"
                      value={condor.expiryDate}
                      disabled={state.run.status === "running"}
                      onChange={(event) => {
                        invalidateReceipt();
                        setCondor({ ...condor, expiryDate: event.target.value });
                      }}
                      aria-describedby={`expiry-hint${issues.expiryDate ? " expiry-error" : ""}`}
                    />
                    <small className="field-hint" id="expiry-hint">
                      The contract expiry used to resolve 14-DTE entry and 4-DTE exit sessions.
                    </small>
                    {issues.expiryDate && (
                      <small className="field-error" id="expiry-error">
                        {issues.expiryDate}
                      </small>
                    )}
                  </div>
                  <div className="field">
                    <label htmlFor="condor-target">Profit target (%)</label>
                    <input
                      id="condor-target"
                      inputMode="decimal"
                      value={condor.profitTargetPercent}
                      disabled={state.run.status === "running"}
                      onChange={(event) => {
                        invalidateReceipt();
                        setCondor({ ...condor, profitTargetPercent: event.target.value });
                      }}
                      aria-describedby={`target-hint${issues.profitTargetPercent ? " target-error" : ""}`}
                    />
                    <small className="field-hint" id="target-hint">
                      Exit when gross profit reaches this percentage of opening credit.
                    </small>
                    {issues.profitTargetPercent && (
                      <small className="field-error" id="target-error">
                        {issues.profitTargetPercent}
                      </small>
                    )}
                  </div>
                  <div className="field">
                    <label htmlFor="condor-stop">Stop loss (%)</label>
                    <input
                      id="condor-stop"
                      inputMode="decimal"
                      value={condor.stopLossPercent}
                      disabled={state.run.status === "running"}
                      onChange={(event) => {
                        invalidateReceipt();
                        setCondor({ ...condor, stopLossPercent: event.target.value });
                      }}
                      aria-describedby={`stop-hint${issues.stopLossPercent ? " stop-error" : ""}`}
                    />
                    <small className="field-hint" id="stop-hint">
                      Exit when gross loss reaches this percentage of opening credit.
                    </small>
                    {issues.stopLossPercent && (
                      <small className="field-error" id="stop-error">
                        {issues.stopLossPercent}
                      </small>
                    )}
                  </div>
                </div>
              )}
              <div className="action-row">
                <button
                  className="primary-action"
                  type="button"
                  disabled={!canRun}
                  onClick={runReplay}
                >
                  Run replay
                </button>
                {state.run.status === "running" && (
                  <button type="button" onClick={cancelReplay}>
                    Cancel
                  </button>
                )}
              </div>
            </section>
          </div>
        </section>
        <section className="quality-section" id="quality" aria-labelledby="quality-title">
          <div className="section-label">
            <p className="kicker">02 · Checkpoint</p>
            <h2 id="quality-title">Data quality</h2>
            <p className="section-guide">
              <strong>How to read this section</strong>A pass means the evidence is structurally
              usable. A warning explains a limitation; it does not silently relax the strategy.
            </p>
          </div>
          <div className="quality-grid">
            <article>
              <Status kind={importState.status === "rejected" ? "failed" : "pass"}>
                {importState.status === "rejected" ? "REJECTED" : "PASS"}
              </Status>
              <h3>Canonical structure</h3>
              <p>
                {importState.status === "rejected"
                  ? `The selected file was rejected. These retained counts belong to ${datasetLabel}.`
                  : `Schema v${report.schemaVersion}; timezone and source identity retained.`}
              </p>
            </article>
            <article>
              <Status
                kind={
                  (playbook === "equity" ? !equityCoverage : optionCoverage !== "ready")
                    ? "warning"
                    : "pass"
                }
              >
                {(playbook === "equity" ? !equityCoverage : optionCoverage !== "ready")
                  ? "WARN"
                  : "PASS"}
              </Status>
              <h3>Selected experiment</h3>
              <p>
                {playbook === "equity"
                  ? equityCoverage
                    ? `${selectedEquityBars} ${equity.symbol.trim()} ${equity.interval} bars are available; EMA warm-up and a first decision are covered.`
                    : issues.coverage || "Choose a valid symbol and interval to check bar coverage."
                  : optionCoverage === "checking"
                    ? "Checking entry readiness outside the interface thread."
                    : optionCoverage === "unavailable"
                      ? "Entry-readiness check unavailable. The replay remains the authoritative result."
                      : optionCoverage === "missing"
                        ? `No entry-ready ${condor.series} basket exists for ${condor.expiryDate}. A replay will produce an honest skipped state.`
                        : `An entry-ready four-leg basket exists for the selected ${playbook} expiry.`}
              </p>
            </article>
            <article>
              <Status kind="neutral">INFO</Status>
              <h3>Provenance</h3>
              <p>
                {dataset.provenance.source}. {dataset.provenance.usageRights}. Active source:{" "}
                {datasetOrigin}.
              </p>
            </article>
            <article>
              <Status kind={report.diagnostics.length ? "warning" : "pass"}>
                {report.diagnostics.length ? "WARN" : "PASS"}
              </Status>
              <h3>Dataset-wide diagnostics</h3>
              <p>
                {report.diagnostics.length
                  ? `${report.diagnostics.length} dataset gap(s) were reported. ${report.diagnostics[0]?.message ?? "Inspect the import evidence before replay."}`
                  : "No structural diagnostics were emitted for the canonical dataset."}
              </p>
            </article>
          </div>
        </section>
        <section className="results-section" id="results" aria-labelledby="results-title">
          <div className="section-label">
            <p className="kicker">03 · Investigate</p>
            <h2 id="results-title">Result and receipt</h2>
            <p className="section-guide">
              <strong>How to read this section</strong>
              Follow the timeline first, then inspect fills and fees, and only then use the net
              P&amp;L as a summary.
            </p>
          </div>
          {state.run.status === "running" && (
            <div className="state-panel" role="status">
              <h3>Replay in progress</h3>
              <p>Current phase: {state.run.phase}.</p>
              <div className="progress-track">
                <span />
              </div>
            </div>
          )}
          {state.run.status === "failed" && (
            <div className="state-panel" role="alert">
              <h3>Replay failed</h3>
              <p>{state.run.message}</p>
              <button type="button" onClick={resetResult}>
                Return to setup
              </button>
            </div>
          )}
          {state.run.status === "cancelled" && (
            <div className="state-panel">
              <h3>Replay cancelled</h3>
              <p>No partial result is presented as complete.</p>
            </div>
          )}
          {!result && state.run.status === "idle" && (
            <div className="empty-result">
              <span aria-hidden="true">03</span>
              <h3>No result yet</h3>
              <p>
                Run the validated case above. The receipt, event trail, and ledger will appear here
                without replacing your settings.
              </p>
            </div>
          )}
          {result &&
            ("settings" in result ? (
              <CondorResult result={result} />
            ) : (
              <EquityResult result={result} />
            ))}
          {receiptStale && (
            <div className="state-panel stale-panel" role="alert">
              <h3>Receipt is stale</h3>
              <p>
                The draft settings changed after this replay. Run again before saving or exporting.
              </p>
            </div>
          )}
          {result && (
            <div className="receipt-actions">
              <button
                type="button"
                disabled={!record || receiptStale}
                onClick={() => void saveLocally()}
              >
                Save locally
              </button>
              <button
                className="primary-action"
                type="button"
                disabled={!record || receiptStale}
                onClick={() =>
                  record && downloadJson(`${record.runId}.audit.json`, exportAuditPackage(record))
                }
              >
                Export audit package
              </button>
              {!record && (
                <p>Audit export is unavailable for a result without a verifiable receipt.</p>
              )}
            </div>
          )}
        </section>
        <section className="history-section" id="history" aria-labelledby="history-title">
          <div className="section-label">
            <p className="kicker">04 · Local records</p>
            <h2 id="history-title">Saved receipts</h2>
            <p className="section-guide">
              <strong>Why save a receipt?</strong>
              It preserves the strategy settings, dataset identity, decisions, fills, and totals
              needed to explain the run later.
            </p>
          </div>
          <div className="history-content">
            {historyError && (
              <div className="state-panel" role="alert">
                <h3>Local history unavailable</h3>
                <p>{historyError}</p>
              </div>
            )}
            {history.length === 0 ? (
              !historyError && (
                <p className="empty-note">No opt-in receipts are saved in this browser profile.</p>
              )
            ) : (
              <ul className="history-list">
                {history.map((item) => (
                  <li key={item.runId}>
                    <div>
                      <strong>{item.strategy.kind.replaceAll("-", " ")}</strong>
                      {item.strategy.kind === "iron-condor" && (
                        <span>
                          {String(item.strategy.configuration.series)} · expiry{" "}
                          {String(item.strategy.configuration.expiryDate)}
                        </span>
                      )}
                      <span>{item.savedAt.replace("T", " ")}</span>
                      <span>{item.completionState}</span>
                    </div>
                    <div className="history-actions">
                      <button type="button" onClick={() => setSelectedHistory(item)}>
                        Reopen
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadJson(`${item.runId}.audit.json`, exportAuditPackage(item))
                        }
                      >
                        Export
                      </button>
                      <button type="button" onClick={() => void deleteSaved(item.runId)}>
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {selectedHistory && (
              <article className="history-receipt" aria-labelledby="history-receipt-title">
                <Status kind="neutral">reopened local receipt</Status>
                <h3 id="history-receipt-title">{selectedHistory.runId}</h3>
                <dl className="metric-grid">
                  <div>
                    <dt>Strategy</dt>
                    <dd>{selectedHistory.strategy.kind}</dd>
                  </div>
                  <div>
                    <dt>Dataset</dt>
                    <dd>{selectedHistory.dataset.datasetId}</dd>
                  </div>
                  <div>
                    <dt>State</dt>
                    <dd>{selectedHistory.completionState}</dd>
                  </div>
                  <div>
                    <dt>
                      {selectedHistory.strategy.kind === "equity-ema"
                        ? "Realized net P&L"
                        : "Net P&L"}
                    </dt>
                    <dd>
                      {selectedHistory.completionState === "completed"
                        ? formatPaise(selectedHistory.summary.netPnlPaise)
                        : "Unavailable until completed"}
                    </dd>
                  </div>
                </dl>
                {selectedHistory.strategy.kind === "iron-condor" ? (
                  <CondorResult
                    result={replayResultFromRecord(selectedHistory) as IronCondorWorkerResult}
                  />
                ) : (
                  <EquityResult
                    result={replayResultFromRecord(selectedHistory) as EquityEmaRunResult}
                  />
                )}
              </article>
            )}
          </div>
        </section>
        <aside className="assumptions" aria-labelledby="assumptions-title">
          <p className="kicker">Method card</p>
          <h2 id="assumptions-title">Assumptions stay attached</h2>
          <div>
            <p className="section-guide">
              These boundaries apply to every result. They explain where the model is intentionally
              simpler than a broker statement or live market.
            </p>
            <ul>
              <li>₹20 brokerage per filled order</li>
              <li>0.5% adverse option slippage with outward tick rounding</li>
              <li>Options compare gross P&amp;L to initial gross credit</li>
              <li>Equity signals fill only at the exact next expected open</li>
              <li>Equity OHLC is raw and unadjusted for splits or other corporate actions</li>
              <li>No taxes, exchange charges, live execution, or performance promise</li>
            </ul>
          </div>
        </aside>
      </main>
      <footer>
        <span>Backtest Trace · explainable research</span>
        <span>Not investment advice · no live trading</span>
      </footer>
      <GuidedTour open={tourOpen} onDismiss={dismissTour} />
    </div>
  );
}

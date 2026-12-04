import { type CanonicalDataset, findIronCondorEntry, resolveDteSession } from "../domain";
import type { WorkerPhase } from "../worker";

export type Playbook = "weekly" | "monthly" | "equity";

export interface CondorSetup {
  readonly expiryDate: string;
  readonly series: "weekly" | "monthly";
  readonly profitTargetPercent: string;
  readonly stopLossPercent: string;
}

export interface EquitySetup {
  readonly symbol: string;
  readonly interval: string;
  readonly allocationRupees: string;
}

export type SetupIssues = Readonly<Record<string, string>>;

const POSITIVE_DECIMAL = /^(?:0|[1-9]\d*)(?:\.\d+)?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function isPositiveDecimal(value: string): boolean {
  return POSITIVE_DECIMAL.test(value) && /[1-9]/.test(value);
}

function isDate(value: string): boolean {
  if (!DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function condorSetupIssues(setup: CondorSetup): SetupIssues {
  const issues: Record<string, string> = {};
  if (!isDate(setup.expiryDate)) issues.expiryDate = "Choose an expiry date.";
  if (!isPositiveDecimal(setup.profitTargetPercent))
    issues.profitTargetPercent = "Enter a positive target percentage.";
  if (!isPositiveDecimal(setup.stopLossPercent))
    issues.stopLossPercent = "Enter a positive stop percentage.";
  return issues;
}

export function equitySetupIssues(setup: EquitySetup): SetupIssues {
  const issues: Record<string, string> = {};
  if (!setup.symbol.trim()) issues.symbol = "Enter an equity symbol.";
  if (!["5m", "15m", "1h", "1d"].includes(setup.interval))
    issues.interval = "Choose a supported execution interval.";
  if (!isPositiveDecimal(setup.allocationRupees)) {
    issues.allocationRupees = "Enter a positive rupee allocation.";
  } else if (rupeesToPaise(setup.allocationRupees) === undefined) {
    issues.allocationRupees = "Use no more than two decimal places.";
  }
  return issues;
}

export function rupeesToPaise(value: string): bigint | undefined {
  if (!isPositiveDecimal(value)) return undefined;
  const [rupees, fraction = ""] = value.split(".");
  if (fraction.length > 2 || !rupees) return undefined;
  return BigInt(rupees) * 100n + BigInt(fraction.padEnd(2, "0"));
}

export function formatPaise(value: bigint): string {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const rupees = absolute / 100n;
  const paise = String(absolute % 100n).padStart(2, "0");
  const grouped = rupees.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${negative ? "−" : ""}₹${grouped}.${paise}`;
}

export function hasEquityCoverage(
  dataset: CanonicalDataset,
  symbol: string,
  interval: string,
): boolean {
  return equityCoverageCount(dataset, symbol, interval) >= 51;
}

export function equityCoverageCount(
  dataset: CanonicalDataset,
  symbol: string,
  interval: string,
): number {
  const normalizedSymbol = symbol.trim();
  return dataset.equityBars.filter(
    (bar) => bar.symbol === normalizedSymbol && bar.interval === interval,
  ).length;
}

export function hasOptionCoverage(
  dataset: CanonicalDataset,
  series: "weekly" | "monthly",
  expiryDate: string,
): boolean {
  try {
    const entrySession = resolveDteSession(dataset, {
      expiryDate,
      requestedDte: 14,
      purpose: "entry",
    });
    if (entrySession.status !== "resolved") return false;
    return (
      findIronCondorEntry(dataset, {
        entrySession,
        series,
        profitTargetPercent: "1",
        stopLossPercent: "1",
      }).status === "opened"
    );
  } catch {
    return false;
  }
}

export function selectedExpiryIssue(
  dataset: CanonicalDataset,
  expiryDate: string,
): string | undefined {
  const calendarDay = dataset.exchangeCalendar.find((day) => day.date === expiryDate);
  return calendarDay?.status === "closed"
    ? "The selected expiry is confirmed closed by this dataset."
    : undefined;
}

export function shouldAcceptResponse(
  activeRequestId: string | undefined,
  responseId: string,
): boolean {
  return activeRequestId === responseId;
}

export type RunState =
  | { readonly status: "idle" }
  | { readonly status: "running"; readonly phase: WorkerPhase | "summarizing" }
  | { readonly status: "failed"; readonly message: string }
  | { readonly status: "cancelled" }
  | { readonly status: "complete" };

export interface InvestigationState {
  readonly run: RunState;
}

export const initialInvestigationState: InvestigationState = { run: { status: "idle" } };

export type InvestigationAction =
  | { readonly type: "worker-progress"; readonly phase: WorkerPhase | "summarizing" }
  | { readonly type: "worker-failure"; readonly message: string }
  | { readonly type: "cancelled" }
  | { readonly type: "complete" }
  | { readonly type: "reset" };

export function investigationReducer(
  _state: InvestigationState,
  action: InvestigationAction,
): InvestigationState {
  if (action.type === "worker-progress") return { run: { status: "running", phase: action.phase } };
  if (action.type === "worker-failure")
    return { run: { status: "failed", message: action.message } };
  if (action.type === "cancelled") return { run: { status: "cancelled" } };
  if (action.type === "complete") return { run: { status: "complete" } };
  return initialInvestigationState;
}

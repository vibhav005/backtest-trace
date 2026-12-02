import type {
  CanonicalDataset,
  OpenCalendarDay,
  OptionContract,
  OptionQuote,
  OptionSnapshot,
} from "./market-data";

export interface IndexedOptionSnapshot {
  readonly snapshot: OptionSnapshot;
  readonly epoch: number;
  readonly localDate: string;
}

export type OptionQuoteIndex = ReadonlyMap<string, ReadonlyMap<string, OptionQuote>>;
export interface IndexedOpenSession {
  readonly session: OpenCalendarDay;
  readonly openEpoch: number;
  readonly closeEpoch: number;
}

const IST_OFFSET_MS = 19_800_000;
const TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?\+05:30$/;
const quoteIndexes = new WeakMap<CanonicalDataset, OptionQuoteIndex>();
const snapshotIndexes = new WeakMap<CanonicalDataset, readonly IndexedOptionSnapshot[]>();
const snapshotIdIndexes = new WeakMap<
  CanonicalDataset,
  ReadonlyMap<string, IndexedOptionSnapshot>
>();
const contractIndexes = new WeakMap<CanonicalDataset, ReadonlyMap<string, OptionContract>>();
const sessionIndexes = new WeakMap<CanonicalDataset, ReadonlyMap<string, IndexedOpenSession>>();

export function parseOptionTimestamp(
  value: string,
): { readonly epoch: number; readonly localDate: string } | undefined {
  const match = TIMESTAMP_PATTERN.exec(value);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const millisecond = Number((match[7] ?? "").padEnd(3, "0"));
  const local = new Date(0);
  local.setUTCHours(hour, minute, second, millisecond);
  local.setUTCFullYear(year, month - 1, day);
  if (
    local.getUTCFullYear() !== year ||
    local.getUTCMonth() !== month - 1 ||
    local.getUTCDate() !== day ||
    local.getUTCHours() !== hour ||
    local.getUTCMinutes() !== minute ||
    local.getUTCSeconds() !== second
  )
    return undefined;
  return {
    epoch: local.getTime() - IST_OFFSET_MS,
    localDate: `${match[1]}-${match[2]}-${match[3]}`,
  };
}

export function optionQuoteIndexFor(dataset: CanonicalDataset): OptionQuoteIndex {
  const existing = quoteIndexes.get(dataset);
  if (existing) return existing;
  const created = new Map<string, Map<string, OptionQuote>>();
  for (const quote of dataset.optionQuotes) {
    const byContract = created.get(quote.snapshotId) ?? new Map<string, OptionQuote>();
    byContract.set(quote.contractId, quote);
    created.set(quote.snapshotId, byContract);
  }
  quoteIndexes.set(dataset, created);
  return created;
}

export function optionSnapshotIndexFor(
  dataset: CanonicalDataset,
): readonly IndexedOptionSnapshot[] {
  const existing = snapshotIndexes.get(dataset);
  if (existing) return existing;
  const created = dataset.optionSnapshots
    .filter((snapshot) => snapshot.exchange === "NSE" && snapshot.underlying === "NIFTY 50")
    .map((snapshot) => ({ snapshot, timestamp: parseOptionTimestamp(snapshot.observedAt) }))
    .filter(
      (item): item is { snapshot: OptionSnapshot; timestamp: NonNullable<typeof item.timestamp> } =>
        item.timestamp !== undefined,
    )
    .map(({ snapshot, timestamp }) => ({ snapshot, ...timestamp }))
    .sort(
      (left, right) =>
        left.epoch - right.epoch ||
        left.snapshot.snapshotId.localeCompare(right.snapshot.snapshotId),
    );
  snapshotIndexes.set(dataset, created);
  return created;
}

export function optionSnapshotIdIndexFor(
  dataset: CanonicalDataset,
): ReadonlyMap<string, IndexedOptionSnapshot> {
  const existing = snapshotIdIndexes.get(dataset);
  if (existing) return existing;
  const created = new Map(
    optionSnapshotIndexFor(dataset).map((item) => [item.snapshot.snapshotId, item]),
  );
  snapshotIdIndexes.set(dataset, created);
  return created;
}

export function optionContractIndexFor(
  dataset: CanonicalDataset,
): ReadonlyMap<string, OptionContract> {
  const existing = contractIndexes.get(dataset);
  if (existing) return existing;
  const created = new Map(
    dataset.optionContracts.map((contract) => [contract.contractId, contract]),
  );
  contractIndexes.set(dataset, created);
  return created;
}

export function openSessionIndexFor(
  dataset: CanonicalDataset,
): ReadonlyMap<string, IndexedOpenSession> {
  const existing = sessionIndexes.get(dataset);
  if (existing) return existing;
  const created = new Map<string, IndexedOpenSession>();
  for (const day of dataset.exchangeCalendar) {
    if (day.status !== "open") continue;
    const open = parseOptionTimestamp(day.sessionOpen);
    const close = parseOptionTimestamp(day.sessionClose);
    if (open && close) {
      created.set(day.date, { session: day, openEpoch: open.epoch, closeEpoch: close.epoch });
    }
  }
  sessionIndexes.set(dataset, created);
  return created;
}

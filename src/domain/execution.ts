export const DEFAULT_BROKERAGE_PAISE = 2_000n;
export const DEFAULT_OPTION_ADVERSE_BPS = 50n;

export type OrderSide = "buy" | "sell";
export type OptionBasketPhase = "entry" | "exit";

export interface FillRequest {
  readonly orderId: string;
  readonly instrumentId: string;
  readonly observedAt: string;
  readonly quantity: number;
  readonly side: OrderSide;
}

export interface DirectFillRequest extends FillRequest {
  readonly pricePaise: bigint;
}

export interface OptionFillRequest extends FillRequest {
  readonly askPaise: bigint;
  readonly bidPaise: bigint;
  readonly phase: OptionBasketPhase;
  readonly tickPaise: bigint;
}

export interface FillConfiguration {
  readonly brokeragePaise?: bigint;
}

export interface OptionFillConfiguration extends FillConfiguration {
  readonly adverseBasisPoints?: bigint;
}

export interface ModeledFill extends FillRequest {
  readonly adjustmentClamped: boolean;
  readonly brokeragePaise: bigint;
  readonly fillKind: "direct" | "option";
  readonly fillPricePaise: bigint;
  readonly grossCashPaise: bigint;
  readonly netCashPaise: bigint;
  readonly sourcePricePaise: bigint;
}

export interface ModeledDirectFill extends ModeledFill, DirectFillRequest {
  readonly fillKind: "direct";
}

export interface ModeledOptionFill extends ModeledFill, OptionFillRequest {
  readonly adverseBasisPoints: bigint;
  readonly fillKind: "option";
}

export type LedgerFill = ModeledDirectFill | ModeledOptionFill;

export interface ResolvedOptionFillConfiguration {
  readonly adverseBasisPoints: bigint;
  readonly brokeragePaise: bigint;
}

export interface OptionBasketExecution {
  readonly configuration: ResolvedOptionFillConfiguration;
  readonly fills: readonly ModeledOptionFill[];
  readonly phase: OptionBasketPhase;
}

export interface PositionBalance {
  readonly instrumentId: string;
  readonly quantity: bigint;
}

export interface FillLedgerSummary {
  readonly brokeragePaise: bigint;
  readonly fillCount: number;
  readonly grossCashPaise: bigint;
  readonly netCashPaise: bigint;
  readonly openPositions: readonly PositionBalance[];
}

const BASIS_POINT_DENOMINATOR = 10_000n;
const IST_OFFSET_MS = 19_800_000;
const IST_TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?\+05:30$/;

function canonicalTimestampEpoch(value: string): number | undefined {
  const match = IST_TIMESTAMP_PATTERN.exec(value);
  if (!match) {
    return undefined;
  }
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
  ) {
    return undefined;
  }
  return local.getTime() - IST_OFFSET_MS;
}

function brokerageFrom(configuration: FillConfiguration): bigint {
  const brokeragePaise = configuration.brokeragePaise ?? DEFAULT_BROKERAGE_PAISE;
  if (brokeragePaise < 0n) {
    throw new RangeError("Brokerage paise must be non-negative.");
  }
  return brokeragePaise;
}

function validateFillRequest(request: FillRequest): void {
  if (request.side !== "buy" && request.side !== "sell") {
    throw new RangeError("Order side must be buy or sell.");
  }
  if (!Number.isSafeInteger(request.quantity) || request.quantity <= 0) {
    throw new RangeError("Quantity must be a positive safe integer.");
  }
  if (!request.orderId.trim() || !request.instrumentId.trim() || !request.observedAt.trim()) {
    throw new RangeError("Order ID, instrument ID, and observation time must be non-blank.");
  }
  if (canonicalTimestampEpoch(request.observedAt) === undefined) {
    throw new RangeError("Observation time must be a canonical +05:30 timestamp.");
  }
}

function createFill<Request extends FillRequest, Kind extends "direct" | "option">(
  request: Request,
  fillKind: Kind,
  sourcePricePaise: bigint,
  fillPricePaise: bigint,
  adjustmentClamped: boolean,
  brokeragePaise: bigint,
): ModeledFill & Request & { readonly fillKind: Kind } {
  const quantity = BigInt(request.quantity);
  const absoluteCashPaise = fillPricePaise * quantity;
  const grossCashPaise = request.side === "buy" ? -absoluteCashPaise : absoluteCashPaise;
  return {
    ...request,
    fillKind,
    sourcePricePaise,
    fillPricePaise,
    adjustmentClamped,
    grossCashPaise,
    brokeragePaise,
    netCashPaise: grossCashPaise - brokeragePaise,
  };
}

function ceilPositive(dividend: bigint, divisor: bigint): bigint {
  return (dividend + divisor - 1n) / divisor;
}

function validateOptionFillRequest(
  request: OptionFillRequest,
  configuration: OptionFillConfiguration,
): { adverseBasisPoints: bigint; brokeragePaise: bigint } {
  validateFillRequest(request);
  if (request.tickPaise <= 0n) {
    throw new RangeError("Tick paise must be positive.");
  }
  if (request.bidPaise <= 0n || request.askPaise <= 0n) {
    throw new RangeError("Bid and ask paise must be positive.");
  }
  if (request.bidPaise > request.askPaise) {
    throw new RangeError("Bid paise must not exceed ask paise.");
  }
  if (request.bidPaise % request.tickPaise !== 0n || request.askPaise % request.tickPaise !== 0n) {
    throw new RangeError("Bid and ask paise must align to the contract tick.");
  }
  const adverseBasisPoints = configuration.adverseBasisPoints ?? DEFAULT_OPTION_ADVERSE_BPS;
  if (adverseBasisPoints < 0n || adverseBasisPoints >= BASIS_POINT_DENOMINATOR) {
    throw new RangeError("Adverse basis points must be between 0 and 9999.");
  }
  return { adverseBasisPoints, brokeragePaise: brokerageFrom(configuration) };
}

function resolveOptionFillConfiguration(
  configuration: OptionFillConfiguration,
): ResolvedOptionFillConfiguration {
  const adverseBasisPoints = configuration.adverseBasisPoints ?? DEFAULT_OPTION_ADVERSE_BPS;
  if (adverseBasisPoints < 0n || adverseBasisPoints >= BASIS_POINT_DENOMINATOR) {
    throw new RangeError("Adverse basis points must be between 0 and 9999.");
  }
  return { adverseBasisPoints, brokeragePaise: brokerageFrom(configuration) };
}

export function modelDirectFill(
  request: DirectFillRequest,
  configuration: FillConfiguration = {},
): ModeledDirectFill {
  validateFillRequest(request);
  if (request.pricePaise <= 0n) {
    throw new RangeError("Fill price paise must be positive.");
  }
  return createFill(
    request,
    "direct",
    request.pricePaise,
    request.pricePaise,
    false,
    brokerageFrom(configuration),
  );
}

export function modelOptionFill(
  request: OptionFillRequest,
  configuration: OptionFillConfiguration = {},
): ModeledOptionFill {
  const { adverseBasisPoints, brokeragePaise } = validateOptionFillRequest(request, configuration);
  const tickDivisor = BASIS_POINT_DENOMINATOR * request.tickPaise;

  if (request.side === "buy") {
    const tickUnits = ceilPositive(
      request.askPaise * (BASIS_POINT_DENOMINATOR + adverseBasisPoints),
      tickDivisor,
    );
    return {
      ...createFill(
        request,
        "option",
        request.askPaise,
        tickUnits * request.tickPaise,
        false,
        brokeragePaise,
      ),
      adverseBasisPoints,
    };
  }

  const unboundedTickUnits =
    (request.bidPaise * (BASIS_POINT_DENOMINATOR - adverseBasisPoints)) / tickDivisor;
  const adjustmentClamped = unboundedTickUnits === 0n;
  const tickUnits = adjustmentClamped ? 1n : unboundedTickUnits;
  return {
    ...createFill(
      request,
      "option",
      request.bidPaise,
      tickUnits * request.tickPaise,
      adjustmentClamped,
      brokeragePaise,
    ),
    adverseBasisPoints,
  };
}

function validateOptionBasketShape(requests: readonly OptionFillRequest[]): void {
  if (requests.length !== 4) {
    throw new RangeError("An option basket requires exactly four leg orders.");
  }
  const first = requests[0];
  if (!first) {
    throw new RangeError("An option basket requires exactly four leg orders.");
  }
  const firstEpoch = canonicalTimestampEpoch(first.observedAt);
  if (
    requests.some(
      (request) =>
        request.phase !== first.phase ||
        canonicalTimestampEpoch(request.observedAt) !== firstEpoch ||
        request.quantity !== first.quantity,
    )
  ) {
    throw new RangeError("Option basket legs must share phase, timestamp, and quantity.");
  }
  const orderIds = new Set(requests.map((request) => request.orderId));
  const instrumentIds = new Set(requests.map((request) => request.instrumentId));
  if (orderIds.size !== 4 || instrumentIds.size !== 4) {
    throw new RangeError("Option basket order and instrument IDs must be unique.");
  }
  const buyCount = requests.filter((request) => request.side === "buy").length;
  if (buyCount !== 2) {
    throw new RangeError("An option basket requires exactly two buy and two sell orders.");
  }
}

function isConsistentOptionFill(fill: ModeledOptionFill): boolean {
  if (fill.fillKind !== "option" || typeof fill.adverseBasisPoints !== "bigint") {
    return false;
  }
  try {
    const expected = modelOptionFill(fill, {
      adverseBasisPoints: fill.adverseBasisPoints,
      brokeragePaise: fill.brokeragePaise,
    });
    return (
      fill.sourcePricePaise === expected.sourcePricePaise &&
      fill.fillPricePaise === expected.fillPricePaise &&
      fill.adjustmentClamped === expected.adjustmentClamped &&
      fill.grossCashPaise === expected.grossCashPaise &&
      fill.netCashPaise === expected.netCashPaise
    );
  } catch {
    return false;
  }
}

function modelOptionBasket(
  requests: readonly OptionFillRequest[],
  configuration: OptionFillConfiguration = {},
): OptionBasketExecution {
  validateOptionBasketShape(requests);
  const first = requests[0];
  if (!first) {
    throw new RangeError("An option basket requires exactly four leg orders.");
  }
  for (const request of requests) {
    validateOptionFillRequest(request, configuration);
  }
  return {
    configuration: resolveOptionFillConfiguration(configuration),
    phase: first.phase,
    fills: requests.map((request) => modelOptionFill(request, configuration)),
  };
}

export function executeOptionBasket(
  requests: readonly OptionFillRequest[],
  configuration: OptionFillConfiguration = {},
): OptionBasketExecution {
  if (requests.some((request) => request.phase === "exit")) {
    throw new RangeError("Exit baskets must close an explicit held basket.");
  }
  if (requests.some((request) => request.phase !== "entry")) {
    throw new RangeError("Opening basket legs must use the entry phase.");
  }
  return modelOptionBasket(requests, configuration);
}

export function closeOptionBasket(
  opening: OptionBasketExecution,
  requests: readonly OptionFillRequest[],
  configuration: OptionFillConfiguration = {},
): OptionBasketExecution {
  if (opening.phase !== "entry" || opening.fills.some((fill) => fill.phase !== "entry")) {
    throw new RangeError("Held opening must be a valid atomic entry basket.");
  }
  try {
    validateOptionBasketShape(opening.fills);
    if (opening.fills.some((fill) => !isConsistentOptionFill(fill))) {
      throw new RangeError("Held opening contains an inconsistent option fill.");
    }
    summarizeFillLedger(opening.fills);
  } catch {
    throw new RangeError("Held opening must be a valid atomic entry basket.");
  }
  if (
    opening.fills.some(
      (fill) =>
        fill.adverseBasisPoints !== opening.configuration.adverseBasisPoints ||
        fill.brokeragePaise !== opening.configuration.brokeragePaise,
    )
  ) {
    throw new RangeError("Held opening must use one cost configuration.");
  }
  if (requests.length !== 4) {
    throw new RangeError("Exit basket legs must reverse every held instrument and quantity.");
  }
  const heldByInstrument = new Map(opening.fills.map((fill) => [fill.instrumentId, fill]));
  const openingTime = canonicalTimestampEpoch(opening.fills[0]?.observedAt ?? "");
  if (
    openingTime === undefined ||
    requests.some((request) => {
      const exitTime = canonicalTimestampEpoch(request.observedAt);
      return exitTime === undefined || exitTime <= openingTime;
    })
  ) {
    throw new RangeError("Exit basket observation must be strictly later than its opening.");
  }
  const openingOrderIds = new Set(opening.fills.map((fill) => fill.orderId));
  if (requests.some((request) => openingOrderIds.has(request.orderId))) {
    throw new RangeError("Exit basket order IDs must differ from opening order IDs.");
  }
  const reversesOpening =
    heldByInstrument.size === 4 &&
    requests.every((request) => {
      const held = heldByInstrument.get(request.instrumentId);
      return (
        request.phase === "exit" &&
        held !== undefined &&
        request.quantity === held.quantity &&
        request.side !== held.side
      );
    });
  if (!reversesOpening) {
    throw new RangeError("Exit basket legs must reverse every held instrument and quantity.");
  }
  if (
    requests.some(
      (request) => request.tickPaise !== heldByInstrument.get(request.instrumentId)?.tickPaise,
    )
  ) {
    throw new RangeError("Exit basket tick must match every held instrument.");
  }
  const effectiveConfiguration = resolveOptionFillConfiguration({
    adverseBasisPoints:
      configuration.adverseBasisPoints ?? opening.configuration.adverseBasisPoints,
    brokeragePaise: configuration.brokeragePaise ?? opening.configuration.brokeragePaise,
  });
  if (
    effectiveConfiguration.adverseBasisPoints !== opening.configuration.adverseBasisPoints ||
    effectiveConfiguration.brokeragePaise !== opening.configuration.brokeragePaise
  ) {
    throw new RangeError("Exit basket cost configuration must match its opening.");
  }
  return modelOptionBasket(requests, effectiveConfiguration);
}

export function summarizeFillLedger(fills: readonly LedgerFill[]): FillLedgerSummary {
  let grossCashPaise = 0n;
  let brokeragePaise = 0n;
  let netCashPaise = 0n;
  const positions = new Map<string, bigint>();
  const orderIds = new Set<string>();

  for (const fill of fills) {
    if (orderIds.has(fill.orderId)) {
      throw new RangeError("Fill ledger order IDs must be unique.");
    }
    orderIds.add(fill.orderId);
    validateFillRequest(fill);
    const quantity = BigInt(fill.quantity);
    const expectedGross = fill.fillPricePaise * quantity * (fill.side === "buy" ? -1n : 1n);
    let modelValid = false;
    if (fill.fillKind === "option") {
      modelValid = isConsistentOptionFill(fill as ModeledOptionFill);
    } else if (fill.fillKind === "direct") {
      const directFill = fill as ModeledDirectFill;
      modelValid =
        typeof directFill.pricePaise === "bigint" &&
        directFill.pricePaise === directFill.sourcePricePaise &&
        directFill.sourcePricePaise === directFill.fillPricePaise &&
        !directFill.adjustmentClamped;
    }
    if (
      fill.fillPricePaise <= 0n ||
      fill.brokeragePaise < 0n ||
      fill.grossCashPaise !== expectedGross ||
      fill.netCashPaise !== fill.grossCashPaise - fill.brokeragePaise ||
      !modelValid
    ) {
      throw new RangeError("Fill ledger contains an inconsistent fill.");
    }
    grossCashPaise += fill.grossCashPaise;
    brokeragePaise += fill.brokeragePaise;
    netCashPaise += fill.netCashPaise;
    const positionDelta = fill.side === "buy" ? quantity : -quantity;
    positions.set(fill.instrumentId, (positions.get(fill.instrumentId) ?? 0n) + positionDelta);
  }

  const openPositions = [...positions]
    .filter(([, quantity]) => quantity !== 0n)
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([instrumentId, quantity]) => ({ instrumentId, quantity }));

  return {
    fillCount: fills.length,
    grossCashPaise,
    brokeragePaise,
    netCashPaise,
    openPositions,
  };
}

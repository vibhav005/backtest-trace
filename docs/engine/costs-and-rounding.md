# Costs and rounding

**Status** Frozen v1 execution economics. Exact money, fill, brokerage, atomic
basket, ledger primitives, Iron Condor exits, and equity EMA execution are
implemented.

**Last reviewed** 2026-12-02

## Modeled options fills

Buy at the recorded ask adjusted upward by 0.5% and round up to the contract tick. Sell at the recorded bid adjusted downward by 0.5% and round down to the tick. Use the same formula for entry and exit. With prices expressed in integer paise:

```text
buyTickUnits  = ceil(askPaise × 1005 / (1000 × tickPaise))
sellTickUnits = max(1, floor(bidPaise × 995 / (1000 × tickPaise)))
buyFillPaise  = buyTickUnits × tickPaise
sellFillPaise = sellTickUnits × tickPaise
```

For a ₹0.05 tick, buying at an ask of ₹10.05 gives a ₹10.15 fill. Selling at a bid of ₹9.95 gives a ₹9.90 fill. The spread and adjustment are included in the fill prices.

The `max(1, ...)` floor applies only to a valid positive source bid. It prevents
an impossible zero-price exchange fill when the bid is already one tick. Record
that the adverse adjustment was clamped; the modeled fill remains one tick.

Parse INR decimals into integer paise for cash, costs and fills. Multiply by whole quantities and compare percentage thresholds using rational arithmetic. Use decimal strings for portable JSON values and format rounded rupee displays independently. [ECMAScript BigInt type](https://tc39.es/ecma262/multipage/ecmascript-data-types-and-values.html#sec-ecmascript-language-types-bigint-type)

The implemented [money](../../src/domain/money.ts) and
[execution](../../src/domain/execution.ts) primitives use `bigint` paise,
side-correct quotes, configurable integer basis points, and one brokerage charge
per returned fill. Option entry baskets require four unique instruments with two
buys and two sells at one timestamp and quantity. Exit baskets must explicitly
reverse every held instrument and quantity before any close fills are returned.

The frozen strategy defaults remain 50 adverse basis points (0.5%) and ₹20 per
filled order. Primitive callers may supply other values for deterministic
verification, but a basket records one effective configuration. Its close
inherits that configuration and rejects conflicting overrides; reconciliation
checks each fill against its recorded effective values. V1 does not expose these
settings in the UI.

## Cash and exit triggers

```text
entryGrossCredit = sum(entry sell fills × quantity) − sum(entry buy fills × quantity)
exitGrossDebit   = sum(exit buy fills × quantity) − sum(exit sell fills × quantity)
grossPnl        = entryGrossCredit − exitGrossDebit
brokerage       = filledLegOrders × ₹20
netPnl          = grossPnl − brokerage
```

The contracted historical lot size is the quantity for each leg. A completed condor has four entry leg orders and four exit leg orders, totaling ₹160 in modeled brokerage. A candidate snapshot used only to evaluate an exit incurs no brokerage. The trigger compares the hypothetical closing gross P&L against the percentage of the original gross credit, using the same modeled closing prices and the unrounded threshold. The realized receipt reports gross movement, brokerage and net P&L.

For a synthetic 50-unit lot, a gross credit of ₹12 per unit and closing debit of ₹7 per unit produce ₹250 gross P&L and ₹90 net P&L.

## Equity brokerage and exclusions

Charge ₹20 for each filled equity order. A completed entry and exit therefore
deduct ₹40 from gross P&L; an unfilled signal has no charge. The receipt records
the entry and exit charges separately.

The [equity engine](../../src/domain/equity-ema.ts) subtracts the entry charge
before whole-share sizing, delegates each observed-open fill to the direct-fill
primitive, and reconciles every completed entry/exit pair through the ledger.

V1 models the stated brokerage only. It does not model STT, GST on transaction
charges, exchange or regulator fees, stamp duty, DP charges, margin, interest,
tax, or assignment. Every report must show this limitation beside net P&L; the
result must not be presented as a broker-contract-note reconciliation.

# Known Limitations

**Status** Implemented boundaries and approved v1 limitations

**Last reviewed** 2026-12-05

- This is historical research software, not investment advice, live execution,
  a broker statement, or a prediction of future returns.
- Public data is synthetic. Users must supply their own lawfully usable canonical
  JSON; CSV adapters and a bundled real NSE dataset are not included.
- The options UI runs one explicitly selected expiry and series at a time. It
  does not aggregate overlapping positions, portfolio margin, weekly/monthly
  cohorts, or multi-expiry performance. The sponsor approved deferring automated
  cohort reporting from v1 on 2026-12-05.
- Costs include ₹20 brokerage per filled order plus the documented adverse
  slippage. Taxes, exchange fees, STT, GST on charges, stamp duty, liquidity
  impact, partial fills, and rejected live orders are not modeled.
- The equity strategy is long-only and uses raw bars. It does not short, adjust
  for corporate actions, or substitute a later open for missing expected data.
- Missing quotes and calendar coverage remain skipped or unresolved. The engine
  never interpolates prices, infers exchange closures, or substitutes strikes.
- History is opt-in IndexedDB data tied to one browser profile and origin.
  Clearing site data removes it; exported audit packages are the portable copy.
- Chrome is the automated browser target. Other modern browsers should support
  the platform APIs but are not release-gate certified.
- Automated semantic and keyboard checks are evidence, not a WCAG conformance
  claim. The release contains no material chart requiring a separate alternative.
- Bundle budgets guard accidental growth, not runtime latency on every device or
  performance with arbitrarily large private datasets.

[Product requirements](../product/prd.md) · [Costs](../engine/costs-and-rounding.md) · [Runbook](runbook.md)

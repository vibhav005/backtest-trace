const INR_DECIMAL_PATTERN = /^(0|[1-9]\d*)(?:\.(\d{1,2}))?$/;
const WHOLE_NUMBER_PATTERN = /^(0|[1-9]\d*)$/;

export function parseInrDecimal(value: unknown): bigint | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const match = INR_DECIMAL_PATTERN.exec(value);
  if (!match) {
    return undefined;
  }

  const whole = match[1];
  if (!whole) {
    return undefined;
  }
  const fraction = (match[2] ?? "").padEnd(2, "0");
  return BigInt(whole) * 100n + BigInt(fraction || "0");
}

export function isNonNegativeWholeNumber(value: unknown): value is string {
  return typeof value === "string" && WHOLE_NUMBER_PATTERN.test(value);
}

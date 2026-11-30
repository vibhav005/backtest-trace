export { parseInrPaise as parseInrDecimal } from "../domain/money";

const WHOLE_NUMBER_PATTERN = /^(0|[1-9]\d*)$/;

export function isNonNegativeWholeNumber(value: unknown): value is string {
  return typeof value === "string" && WHOLE_NUMBER_PATTERN.test(value);
}

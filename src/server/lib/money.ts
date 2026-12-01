// Parses Dutch-formatted euro input ("12,34", "1.234,56", "-12,34") to integer cents.
export function parseEuroToCents(input: string): number {
  const cleaned = input.trim().replace(/\./g, "").replace(",", ".");
  const value = Number(cleaned);
  if (!Number.isFinite(value)) {
    throw new Error("invalid_amount");
  }
  return Math.round(value * 100);
}

// Mirrors the server's suggestion heuristic (src/server/lib/categoryRules.ts)
// for an instant default while the user types -- the server is still the
// source of truth for what actually gets matched.
export function suggestRulePattern(description: string): string {
  const namePart = description.split(" - ")[0] ?? description;
  return namePart.replace(/\s*\d{3,}.*$/, "").trim();
}

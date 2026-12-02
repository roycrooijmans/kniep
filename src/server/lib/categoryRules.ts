export interface CategoryRule {
  id: number;
  match_pattern: string;
  category_id: number;
}

// Deterministic substring matching, case-insensitive. When more than one
// rule matches, the longest pattern wins, since it's the more specific one
// (e.g. "Albert Heijn" over a hypothetical generic "Heijn").
export function matchRule(rules: CategoryRule[], description: string): CategoryRule | null {
  const haystack = description.toLowerCase();
  let best: CategoryRule | null = null;
  for (const rule of rules) {
    const pattern = rule.match_pattern.toLowerCase();
    if (pattern.length === 0) continue;
    if (haystack.includes(pattern)) {
      if (!best || rule.match_pattern.length > best.match_pattern.length) {
        best = rule;
      }
    }
  }
  return best;
}

// Best-effort merchant name guess from a transaction description, used to
// pre-fill a new rule's pattern. Takes the part before our own " - "
// separator (name vs. bank's free-text memo) and strips trailing card/pas
// numbers. The user can always edit the suggestion before saving.
export function suggestRulePattern(description: string): string {
  const namePart = description.split(" - ")[0] ?? description;
  return namePart.replace(/\s*\d{3,}.*$/, "").trim();
}

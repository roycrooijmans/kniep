import { parseCsv, detectDelimiter } from "./csv.js";
import { parseEuroToCents } from "./money.js";

export interface ParsedIngRow {
  date: string; // YYYY-MM-DD
  description: string;
  amountCents: number; // positive
  type: "income" | "expense";
}

// ING NL export columns, quoted fields, comma- or semicolon-separated
// (verified against real exports of both kinds -- see detectDelimiter):
// "Datum","Naam / Omschrijving","Rekening","Tegenrekening","Code","Af Bij","Bedrag (EUR)","Mutatiesoort","Mededelingen"[,"Saldo na mutatie","Tag"]
// Datum is YYYYMMDD, Af Bij is "Af" (expense) or "Bij" (income). Columns
// are looked up by name, so extra trailing columns (balance, tag) are fine.
const REQUIRED_HEADERS = ["Datum", "Naam / Omschrijving", "Af Bij", "Bedrag (EUR)"];

function toIsoDate(ingDate: string): string {
  const match = /^(\d{4})(\d{2})(\d{2})$/.exec(ingDate.trim());
  if (!match) throw new Error("invalid_date");
  return `${match[1]}-${match[2]}-${match[3]}`;
}

export function parseIngCsv(text: string): ParsedIngRow[] {
  const rows = parseCsv(text, detectDelimiter(text));
  if (rows.length === 0) throw new Error("empty_file");

  const header = rows[0].map((h) => h.trim());
  for (const required of REQUIRED_HEADERS) {
    if (!header.includes(required)) {
      throw new Error("unrecognized_format");
    }
  }

  const dateIdx = header.indexOf("Datum");
  const descIdx = header.indexOf("Naam / Omschrijving");
  const mededelingenIdx = header.indexOf("Mededelingen");
  const afBijIdx = header.indexOf("Af Bij");
  const bedragIdx = header.indexOf("Bedrag (EUR)");

  const result: ParsedIngRow[] = [];
  for (const row of rows.slice(1)) {
    if (row.length < header.length) continue;

    const date = toIsoDate(row[dateIdx]);
    const afBij = row[afBijIdx].trim();
    const amountCents = Math.abs(parseEuroToCents(row[bedragIdx]));
    const namePart = row[descIdx]?.trim() ?? "";
    const mededelingen = mededelingenIdx >= 0 ? row[mededelingenIdx]?.trim() ?? "" : "";
    const description = [namePart, mededelingen].filter(Boolean).join(" - ").slice(0, 500);

    result.push({
      date,
      description,
      amountCents,
      type: afBij === "Bij" ? "income" : "expense",
    });
  }

  return result;
}

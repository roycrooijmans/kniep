// ING exports use either comma or semicolon as the field separator,
// seemingly depending on the exporting user's own Excel/regional settings
// -- there's no header flag for it, so this guesses from whichever
// separator appears more often, outside quotes, on the first line.
export function detectDelimiter(text: string): "," | ";" {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  let inQuotes = false;
  let commas = 0;
  let semicolons = 0;
  for (const ch of firstLine) {
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes && ch === ",") {
      commas++;
    } else if (!inQuotes && ch === ";") {
      semicolons++;
    }
  }
  return semicolons > commas ? ";" : ",";
}

// Minimal RFC4180-style CSV parser: handles quoted fields, embedded
// separators, escaped quotes ("") and both \n and \r\n line endings. Good
// enough for bank export files, without pulling in a dependency for it.
export function parseCsv(text: string, delimiter: "," | ";" = ","): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  const pushField = () => {
    row.push(field);
    field = "";
  };
  const pushRow = () => {
    pushField();
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      pushField();
    } else if (ch === "\r") {
      // skip; \n (or end of input) handles the row break
    } else if (ch === "\n") {
      pushRow();
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    pushRow();
  }

  return rows.filter((r) => !(r.length === 1 && r[0] === ""));
}

import { useEffect, useState } from "react";
import { apiFetch } from "../lib/api.js";
import { formatCents } from "../lib/money.js";

interface TemplateLine {
  category_id: number;
  category_name: string;
  amount_cents: number;
}

interface MonthLine {
  category_id: number;
  category_name: string;
  allocated_cents: number;
  spent_cents: number;
}

function toEuroInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

function now(): { year: number; month: number } {
  const d = new Date();
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

export default function Budget() {
  const { year, month } = now();
  const [template, setTemplate] = useState<TemplateLine[] | null>(null);
  const [templateDraft, setTemplateDraft] = useState<Record<number, string>>({});
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [monthLines, setMonthLines] = useState<MonthLine[] | null>(null);
  const [editingCategory, setEditingCategory] = useState<number | null>(null);
  const [editValue, setEditValue] = useState("");

  function loadTemplate() {
    apiFetch<TemplateLine[]>("/api/budget/template").then((lines) => {
      setTemplate(lines);
      setTemplateDraft(
        Object.fromEntries(lines.map((l) => [l.category_id, toEuroInput(l.amount_cents)]))
      );
    });
  }

  function loadMonth() {
    apiFetch<MonthLine[]>(`/api/budget/months/${year}/${month}`).then(setMonthLines);
  }

  useEffect(() => {
    loadTemplate();
    loadMonth();
  }, []);

  async function saveTemplate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setTemplateError(null);
    try {
      await apiFetch("/api/budget/template", {
        method: "PUT",
        body: JSON.stringify({
          lines: Object.entries(templateDraft).map(([categoryId, amount]) => ({
            categoryId: Number(categoryId),
            amount,
          })),
        }),
      });
      loadTemplate();
      loadMonth();
    } catch (err) {
      setTemplateError(err instanceof Error ? err.message : "Er ging iets mis");
    }
  }

  async function saveMonthOverride(categoryId: number) {
    await apiFetch(`/api/budget/months/${year}/${month}/categories/${categoryId}`, {
      method: "PATCH",
      body: JSON.stringify({ amount: editValue }),
    });
    setEditingCategory(null);
    loadMonth();
  }

  const monthNames = [
    "januari", "februari", "maart", "april", "mei", "juni",
    "juli", "augustus", "september", "oktober", "november", "december",
  ];

  return (
    <div className="p-4 space-y-6">
      <h1 className="text-xl font-semibold">Budget</h1>

      <section className="space-y-2">
        <h2 className="font-medium">
          Deze maand — {monthNames[month - 1]} {year}
        </h2>
        <p className="text-sm text-slate-500">
          Wat heb je nog over per potje, deze maand.
        </p>
        {monthLines === null && <p className="text-slate-500">Laden...</p>}
        <ul className="space-y-1">
          {monthLines?.map((l) => {
            const remaining = l.allocated_cents - l.spent_cents;
            const isEditing = editingCategory === l.category_id;
            return (
              <li
                key={l.category_id}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2"
              >
                <div className="flex items-center justify-between">
                  <div className="font-medium">{l.category_name}</div>
                  <div className={remaining < 0 ? "font-medium text-red-600" : "font-medium text-emerald-600"}>
                    {formatCents(remaining)} over
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <div>
                    {formatCents(l.spent_cents)} uitgegeven van {formatCents(l.allocated_cents)}
                  </div>
                  {isEditing ? (
                    <div className="flex items-center gap-1">
                      <input
                        autoFocus
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        className="w-20 rounded border border-slate-300 px-1 py-0.5"
                      />
                      <button
                        className="text-emerald-600"
                        onClick={() => saveMonthOverride(l.category_id)}
                      >
                        Opslaan
                      </button>
                    </div>
                  ) : (
                    <button
                      className="text-slate-400"
                      onClick={() => {
                        setEditingCategory(l.category_id);
                        setEditValue(toEuroInput(l.allocated_cents));
                      }}
                    >
                      Deze maand aanpassen
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-medium">Standaardbudget</h2>
        <p className="text-sm text-slate-500">
          Dit is je vaste verdeling. Elke nieuwe maand begint hiermee — je kunt
          een losse maand altijd nog bijstellen hierboven.
        </p>
        <form onSubmit={saveTemplate} className="space-y-2">
          <ul className="space-y-1">
            {template?.map((l) => (
              <li
                key={l.category_id}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2"
              >
                <span>{l.category_name}</span>
                <input
                  value={templateDraft[l.category_id] ?? ""}
                  onChange={(e) =>
                    setTemplateDraft((d) => ({ ...d, [l.category_id]: e.target.value }))
                  }
                  placeholder="0,00"
                  className="w-24 rounded border border-slate-300 px-2 py-1 text-right"
                />
              </li>
            ))}
          </ul>
          {templateError && <p className="text-sm text-red-600">{templateError}</p>}
          <button type="submit" className="w-full rounded-full bg-emerald-600 px-4 py-2 text-white">
            Standaardbudget opslaan
          </button>
        </form>
      </section>
    </div>
  );
}

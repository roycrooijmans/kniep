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
  upcoming_cents: number;
}

interface Category {
  id: number;
  name: string;
}

interface CategoryAverage {
  categoryId: number;
  avgCents: number;
}

interface PlannedItem {
  id: number;
  description: string;
  amount_cents: number;
  category_id: number | null;
  category_name: string | null;
  recurrence: "monthly" | "once";
  next_due_date: string;
}

function toEuroInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

function now(): { year: number; month: number } {
  const d = new Date();
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function Budget() {
  const { year, month } = now();
  const [template, setTemplate] = useState<TemplateLine[] | null>(null);
  const [templateDraft, setTemplateDraft] = useState<Record<number, string>>({});
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [monthLines, setMonthLines] = useState<MonthLine[] | null>(null);
  const [editingCategory, setEditingCategory] = useState<number | null>(null);
  const [editValue, setEditValue] = useState("");

  const [categories, setCategories] = useState<Category[]>([]);
  const [plannedItems, setPlannedItems] = useState<PlannedItem[] | null>(null);
  const [showItemForm, setShowItemForm] = useState(false);
  const [editingItem, setEditingItem] = useState<PlannedItem | null>(null);
  const [itemError, setItemError] = useState<string | null>(null);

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

  function loadPlannedItems() {
    apiFetch<PlannedItem[]>("/api/planned-items").then(setPlannedItems);
  }

  useEffect(() => {
    loadTemplate();
    loadMonth();
    loadPlannedItems();
    apiFetch<Category[]>("/api/categories").then(setCategories);
  }, []);

  function openAddItem() {
    setEditingItem(null);
    setShowItemForm(true);
    setItemError(null);
  }

  function openEditItem(item: PlannedItem) {
    setEditingItem(item);
    setShowItemForm(true);
    setItemError(null);
  }

  async function handleItemSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setItemError(null);
    const form = new FormData(e.currentTarget);
    const categoryId = form.get("categoryId");
    const payload = {
      description: form.get("description"),
      amount: form.get("amount"),
      categoryId: categoryId ? Number(categoryId) : null,
      recurrence: form.get("recurrence"),
      nextDueDate: form.get("nextDueDate"),
    };
    try {
      if (editingItem) {
        await apiFetch(`/api/planned-items/${editingItem.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/api/planned-items", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      setShowItemForm(false);
      setEditingItem(null);
      loadPlannedItems();
      loadMonth();
    } catch (err) {
      setItemError(err instanceof Error ? err.message : "Er ging iets mis");
    }
  }

  async function handleDeleteItem(id: number) {
    await apiFetch(`/api/planned-items/${id}`, { method: "DELETE" });
    loadPlannedItems();
    loadMonth();
  }

  async function handleMarkPaid(id: number) {
    await apiFetch(`/api/planned-items/${id}/mark-paid`, { method: "POST" });
    loadPlannedItems();
    loadMonth();
  }

  async function handleSuggestFromHistory() {
    const { averages } = await apiFetch<{ averages: CategoryAverage[] }>(
      "/api/insights/history?months=12"
    );
    const byCategory = new Map(averages.map((a) => [a.categoryId, a.avgCents]));
    setTemplateDraft((draft) => {
      const next = { ...draft };
      for (const categoryId of Object.keys(next).map(Number)) {
        const avg = byCategory.get(categoryId);
        if (avg !== undefined) next[categoryId] = toEuroInput(avg);
      }
      return next;
    });
  }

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
          Wat heb je nog over per potje, deze maand. "Deze maand aanpassen"
          verandert alleen deze maand — voor een blijvende wijziging, zie
          "Budget per potje instellen" hieronder.
        </p>
        {monthLines === null && <p className="text-slate-500">Laden...</p>}
        <ul className="space-y-1">
          {monthLines?.map((l) => {
            const remaining = l.allocated_cents - l.spent_cents - l.upcoming_cents;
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
                    {l.upcoming_cents > 0 && ` · ${formatCents(l.upcoming_cents)} nog te betalen`}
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

      <section className="space-y-2 rounded-lg border-2 border-emerald-600 bg-emerald-50 p-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-emerald-900">Budget per potje instellen</h2>
          <button
            type="button"
            className="text-sm text-emerald-600"
            onClick={handleSuggestFromHistory}
          >
            Vul in met gemiddelde besteding
          </button>
        </div>
        <p className="text-sm text-emerald-800">
          Dit is je vaste verdeling. Elke nieuwe maand begint hiermee — je kunt
          een losse maand altijd nog bijstellen bij "Deze maand" hierboven. De
          knop vult een suggestie in op basis van je besteding in de laatste 12
          maanden — je kiest zelf of je dat bedrag ook echt aanhoudt.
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

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">Geplande inkomsten en uitgaven</h2>
          <button
            className="rounded-full bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white"
            onClick={openAddItem}
          >
            Item toevoegen
          </button>
        </div>
        <p className="text-sm text-slate-500">
          Vaste lasten zoals huur, verzekeringen of abonnementen. Nog niet
          betaalde items trekken we af van wat je nog kunt besteden.
        </p>

        {showItemForm && (
          <form
            onSubmit={handleItemSubmit}
            className="space-y-2 rounded-lg border border-slate-200 bg-white p-3"
          >
            <input
              name="description"
              placeholder="Omschrijving (bijv. Hypotheek)"
              required
              defaultValue={editingItem?.description ?? ""}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              name="amount"
              placeholder="Bedrag (bijv. 150,00)"
              required
              defaultValue={editingItem ? toEuroInput(editingItem.amount_cents) : ""}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <select
              name="categoryId"
              defaultValue={editingItem?.category_id ?? ""}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="">Geen categorie</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              name="recurrence"
              defaultValue={editingItem?.recurrence ?? "monthly"}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="monthly">Elke maand</option>
              <option value="once">Eenmalig</option>
            </select>
            <label className="block text-sm text-slate-600">
              Volgende vervaldatum
              <input
                type="date"
                name="nextDueDate"
                required
                defaultValue={editingItem?.next_due_date ?? todayIso()}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            {itemError && <p className="text-sm text-red-600">{itemError}</p>}
            <div className="flex gap-2">
              <button type="submit" className="flex-1 rounded-full bg-emerald-600 px-4 py-2 text-white">
                Opslaan
              </button>
              <button
                type="button"
                className="rounded-full border border-slate-300 px-4 py-2"
                onClick={() => {
                  setShowItemForm(false);
                  setEditingItem(null);
                }}
              >
                Annuleren
              </button>
            </div>
          </form>
        )}

        {plannedItems === null && <p className="text-slate-500">Laden...</p>}
        {plannedItems?.length === 0 && <p className="text-slate-500">Nog geen geplande items.</p>}
        <ul className="space-y-1">
          {plannedItems?.map((item) => (
            <li
              key={item.id}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-medium">{item.description}</span>
                <span>{formatCents(item.amount_cents)}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>
                  {item.category_name ?? "Geen categorie"} ·{" "}
                  {item.recurrence === "monthly" ? "elke maand" : "eenmalig"} · vervalt{" "}
                  {item.next_due_date}
                </span>
                <div className="flex gap-3">
                  <button className="text-emerald-600" onClick={() => handleMarkPaid(item.id)}>
                    Markeer als betaald
                  </button>
                  <button onClick={() => openEditItem(item)}>Bewerken</button>
                  <button className="text-red-600" onClick={() => handleDeleteItem(item.id)}>
                    Verwijderen
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

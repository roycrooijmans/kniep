import { useEffect, useState } from "react";
import { apiFetch } from "../lib/api.js";
import { formatCents } from "../lib/money.js";

interface Account {
  id: number;
  name: string;
}

interface Category {
  id: number;
  name: string;
}

interface MonthCategoryLine {
  category_id: number;
  category_name: string;
  allocated_cents: number;
  spent_cents: number;
}

interface MonthInsights {
  incomeCents: number;
  expensesCents: number;
  categories: MonthCategoryLine[];
}

interface HistoryMonth {
  year: number;
  month: number;
  incomeCents: number;
  expensesCents: number;
}

interface CategoryAverage {
  categoryId: number;
  categoryName: string;
  avgCents: number;
}

interface History {
  months: HistoryMonth[];
  averages: CategoryAverage[];
}

const monthNames = [
  "januari", "februari", "maart", "april", "mei", "juni",
  "juli", "augustus", "september", "oktober", "november", "december",
];

function thisYearMonth(): { year: number; month: number } {
  const d = new Date();
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

export default function Inzicht() {
  const { year, month } = thisYearMonth();
  const [selectedYear, setSelectedYear] = useState(year);
  const [selectedMonth, setSelectedMonth] = useState(month);
  const [accountId, setAccountId] = useState<string>("");
  const [categoryId, setCategoryId] = useState<string>("");

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [monthInsights, setMonthInsights] = useState<MonthInsights | null>(null);
  const [history, setHistory] = useState<History | null>(null);

  useEffect(() => {
    apiFetch<Account[]>("/api/accounts").then(setAccounts);
    apiFetch<Category[]>("/api/categories").then(setCategories);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams({
      year: String(selectedYear),
      month: String(selectedMonth),
    });
    if (accountId) params.set("accountId", accountId);
    apiFetch<MonthInsights>(`/api/insights/month?${params}`).then(setMonthInsights);
  }, [selectedYear, selectedMonth, accountId]);

  useEffect(() => {
    const params = new URLSearchParams({ months: "12" });
    if (accountId) params.set("accountId", accountId);
    if (categoryId) params.set("categoryId", categoryId);
    apiFetch<History>(`/api/insights/history?${params}`).then(setHistory);
  }, [accountId, categoryId]);

  const visibleCategories = monthInsights?.categories.filter(
    (c) => c.allocated_cents > 0 || c.spent_cents > 0
  );
  const maxHistoryExpense = history ? Math.max(1, ...history.months.map((m) => m.expensesCents)) : 1;

  return (
    <div className="p-4 space-y-6">
      <h1 className="text-xl font-semibold">Inzicht</h1>
      <p className="text-slate-500">
        Terugkijken: zie je eerdere inkomen en uitgaven, en of je nog goed zit
        of iets meer hebt uitgegeven dan gepland.
      </p>

      <section className="flex gap-2">
        <select
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
          className="flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
        >
          <option value="">Alle rekeningen</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
        >
          <option value="">Alle categorieën</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">Per maand</h2>
          <select
            value={`${selectedYear}-${selectedMonth}`}
            onChange={(e) => {
              const [y, m] = e.target.value.split("-").map(Number);
              setSelectedYear(y);
              setSelectedMonth(m);
            }}
            className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
          >
            {Array.from({ length: 12 }, (_, i) => {
              const d = new Date(year, month - 1 - i, 1);
              return d;
            }).map((d) => (
              <option key={`${d.getFullYear()}-${d.getMonth() + 1}`} value={`${d.getFullYear()}-${d.getMonth() + 1}`}>
                {monthNames[d.getMonth()]} {d.getFullYear()}
              </option>
            ))}
          </select>
        </div>

        {monthInsights === null && <p className="text-slate-500">Laden...</p>}
        {monthInsights && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="text-xs text-slate-500">Inkomen</div>
                <div className="text-lg font-medium">{formatCents(monthInsights.incomeCents)}</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="text-xs text-slate-500">Uitgaven</div>
                <div className="text-lg font-medium">{formatCents(monthInsights.expensesCents)}</div>
              </div>
            </div>

            <ul className="space-y-1">
              {visibleCategories?.map((c) => {
                const remaining = c.allocated_cents - c.spent_cents;
                return (
                  <li
                    key={c.category_id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <span>{c.category_name}</span>
                    <span className={remaining < 0 ? "text-red-600" : "text-slate-600"}>
                      {formatCents(c.spent_cents)} van {formatCents(c.allocated_cents)}
                    </span>
                  </li>
                );
              })}
              {visibleCategories?.length === 0 && (
                <p className="text-sm text-slate-500">Geen uitgaven of budget deze maand.</p>
              )}
            </ul>
          </>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="font-medium">Laatste 12 maanden</h2>
        {history === null && <p className="text-slate-500">Laden...</p>}
        {history && (
          <ul className="space-y-1">
            {history.months.map((m) => (
              <li key={`${m.year}-${m.month}`} className="flex items-center gap-2 text-sm">
                <span className="w-20 shrink-0 text-slate-500">
                  {monthNames[m.month - 1].slice(0, 3)} {m.year}
                </span>
                <div className="h-3 flex-1 overflow-hidden rounded bg-slate-100">
                  <div
                    className="h-full rounded bg-emerald-500"
                    style={{ width: `${(m.expensesCents / maxHistoryExpense) * 100}%` }}
                  />
                </div>
                <span className="w-20 shrink-0 text-right">{formatCents(m.expensesCents)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {history && history.averages.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-medium">Gemiddelde besteding per categorie</h2>
          <p className="text-sm text-slate-500">Over de laatste 12 maanden, per maand.</p>
          <ul className="space-y-1">
            {history.averages.map((a) => (
              <li
                key={a.categoryId}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <span>{a.categoryName}</span>
                <span className="text-slate-600">{formatCents(a.avgCents)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

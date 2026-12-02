import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../lib/api.js";
import { formatCents } from "../lib/money.js";

interface DashboardCategory {
  categoryId: number;
  categoryName: string;
  allocatedCents: number;
  spentCents: number;
  upcomingCents: number;
  remainingCents: number;
}

interface DashboardData {
  year: number;
  month: number;
  incomeCents: number;
  spentCents: number;
  allocatedCents: number;
  upcomingCents: number;
  remainingCents: number;
  categories: DashboardCategory[];
  overBudgetCategoryNames: string[];
  uncategorizedCount: number;
  lastImportAt: string | null;
}

const monthNames = [
  "januari", "februari", "maart", "april", "mei", "juni",
  "juli", "augustus", "september", "oktober", "november", "december",
];

export default function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    apiFetch<DashboardData>("/api/dashboard").then(setData);
  }, []);

  if (data === null) {
    return (
      <div className="p-4">
        <p className="text-slate-500">Laden...</p>
      </div>
    );
  }

  const overBudget = data.overBudgetCategoryNames;

  return (
    <div className="p-4 space-y-6">
      <h1 className="text-xl font-semibold">Dashboard</h1>
      <p className="text-sm text-slate-500">
        {monthNames[data.month - 1]} {data.year}
      </p>

      <section className="rounded-xl bg-white p-4 text-center">
        <div className="text-sm text-slate-500">Nog te besteden</div>
        <div
          className={
            data.remainingCents < 0
              ? "text-3xl font-semibold text-red-600"
              : "text-3xl font-semibold text-emerald-600"
          }
        >
          {formatCents(data.remainingCents)}
        </div>
        {data.upcomingCents > 0 && (
          <div className="text-xs text-slate-500">
            waarvan {formatCents(data.upcomingCents)} nog te betalen deze maand
          </div>
        )}
      </section>

      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="text-xs text-slate-500">Wat komt er binnen?</div>
          <div className="text-lg font-medium">{formatCents(data.incomeCents)}</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="text-xs text-slate-500">Wat gaat eruit?</div>
          <div className="text-lg font-medium">{formatCents(data.spentCents)}</div>
        </div>
      </section>

      {overBudget.length > 0 && (
        <section className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          Iets meer uitgegeven dan gepland bij: {overBudget.join(", ")}.
        </section>
      )}

      {data.uncategorizedCount > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
          <Link to="/transacties" className="text-emerald-600">
            {data.uncategorizedCount}{" "}
            {data.uncategorizedCount === 1 ? "transactie mist" : "transacties missen"} nog een
            categorie
          </Link>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="font-medium">Budget per potje</h2>
        <ul className="space-y-1">
          {data.categories
            .filter((c) => c.allocatedCents > 0 || c.spentCents > 0 || c.upcomingCents > 0)
            .map((c) => (
              <li
                key={c.categoryId}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2"
              >
                <span>{c.categoryName}</span>
                <span
                  className={
                    c.remainingCents < 0 ? "text-red-600" : "text-slate-600"
                  }
                >
                  {formatCents(c.remainingCents)} over
                </span>
              </li>
            ))}
          {data.categories.every(
            (c) => c.allocatedCents === 0 && c.spentCents === 0 && c.upcomingCents === 0
          ) && (
            <p className="text-sm text-slate-500">
              Nog geen budget ingesteld. Dat doe je bij Budget.
            </p>
          )}
        </ul>
      </section>

      <p className="text-xs text-slate-400">
        {data.lastImportAt
          ? `Laatste import: ${new Date(data.lastImportAt.replace(" ", "T") + "Z").toLocaleDateString("nl-NL")}`
          : "Laatste import: nog geen CSV-import uitgevoerd."}
      </p>
    </div>
  );
}

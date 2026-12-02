import { useEffect, useState } from "react";
import { apiFetch } from "../lib/api.js";
import { formatCents } from "../lib/money.js";

interface Account {
  id: number;
  name: string;
  type: "checking" | "savings";
  in_budget: number;
  balance_cents: number;
}

export default function Instellingen() {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function load() {
    apiFetch<Account[]>("/api/accounts").then(setAccounts);
  }

  useEffect(load, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    try {
      await apiFetch("/api/accounts", {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          type: form.get("type"),
          inBudget: form.get("inBudget") === "on",
          openingBalance: form.get("openingBalance") || "0",
        }),
      });
      setShowForm(false);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Er ging iets mis");
    }
  }

  return (
    <div className="p-4 space-y-4">
      <h1 className="text-xl font-semibold">Instellingen</h1>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">Rekeningen</h2>
          <button
            className="rounded-full bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white"
            onClick={() => setShowForm((v) => !v)}
          >
            {showForm ? "Annuleren" : "Rekening toevoegen"}
          </button>
        </div>

        {showForm && (
          <form onSubmit={handleSubmit} className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
            <input
              name="name"
              placeholder="Naam (bijv. Betaalrekening)"
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <select name="type" className="w-full rounded-lg border border-slate-300 px-3 py-2">
              <option value="checking">Betaalrekening</option>
              <option value="savings">Spaarrekening</option>
            </select>
            <input
              name="openingBalance"
              placeholder="Startsaldo (bijv. 1234,56)"
              defaultValue="0"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" name="inBudget" defaultChecked />
              Meetellen in budget
            </label>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button type="submit" className="w-full rounded-full bg-emerald-600 px-4 py-2 text-white">
              Opslaan
            </button>
          </form>
        )}

        {accounts === null && <p className="text-slate-500">Laden...</p>}
        {accounts?.length === 0 && (
          <p className="text-slate-500">Nog geen rekeningen toegevoegd.</p>
        )}
        <ul className="space-y-1">
          {accounts?.map((a) => (
            <li
              key={a.id}
              className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2"
            >
              <div>
                <div className="font-medium">{a.name}</div>
                <div className="text-xs text-slate-500">
                  {a.type === "checking" ? "Betaalrekening" : "Spaarrekening"}
                  {!a.in_budget && " · buiten budget"}
                </div>
              </div>
              <div className="font-medium">{formatCents(a.balance_cents)}</div>
            </li>
          ))}
        </ul>
      </section>

      <p className="text-slate-500">
        Categorieën, categoriseringsregels en gebruikers beheer je hier binnenkort.
      </p>

      <section className="space-y-1 border-t border-slate-200 pt-4 text-sm text-slate-400">
        <p>kniep. — Grip op de knip.</p>
        <p>Een prutswerk.-project.</p>
      </section>
    </div>
  );
}

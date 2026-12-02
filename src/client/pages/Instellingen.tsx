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

interface Category {
  id: number;
  name: string;
}

interface Rule {
  id: number;
  match_pattern: string;
  category_id: number;
  category_name: string;
}

export default function Instellingen() {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [showRuleForm, setShowRuleForm] = useState(false);
  const [editingRule, setEditingRule] = useState<Rule | null>(null);
  const [ruleError, setRuleError] = useState<string | null>(null);
  const [applyResult, setApplyResult] = useState<string | null>(null);

  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  function load() {
    apiFetch<Account[]>("/api/accounts").then(setAccounts);
  }

  function loadRules() {
    apiFetch<Rule[]>("/api/rules").then(setRules);
  }

  useEffect(() => {
    load();
    loadRules();
    apiFetch<Category[]>("/api/categories").then(setCategories);
  }, []);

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

  function openAddRule() {
    setEditingRule(null);
    setShowRuleForm(true);
    setRuleError(null);
  }

  function openEditRule(rule: Rule) {
    setEditingRule(rule);
    setShowRuleForm(true);
    setRuleError(null);
  }

  async function handleRuleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setRuleError(null);
    const form = new FormData(e.currentTarget);
    const payload = {
      pattern: form.get("pattern"),
      categoryId: Number(form.get("categoryId")),
    };
    try {
      if (editingRule) {
        await apiFetch(`/api/rules/${editingRule.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/api/rules", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      setShowRuleForm(false);
      setEditingRule(null);
      loadRules();
    } catch (err) {
      setRuleError(err instanceof Error ? err.message : "Er ging iets mis");
    }
  }

  async function handleDeleteRule(id: number) {
    await apiFetch(`/api/rules/${id}`, { method: "DELETE" });
    loadRules();
  }

  async function handleRestoreFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (
      !window.confirm(
        "Dit vervangt al je huidige gegevens door de inhoud van dit backupbestand. Doorgaan?"
      )
    ) {
      return;
    }

    setRestoreError(null);
    setRestoring(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      const fileBase64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
      await apiFetch("/api/backup/restore", {
        method: "POST",
        body: JSON.stringify({ fileBase64 }),
      });
      window.location.reload();
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : "Herstellen is mislukt");
      setRestoring(false);
    }
  }

  async function handleApplyRules() {
    setApplyResult(null);
    const result = await apiFetch<{ updated: number }>("/api/rules/apply", { method: "POST" });
    setApplyResult(
      result.updated === 0
        ? "Geen transacties aangepast."
        : `${result.updated} ${result.updated === 1 ? "transactie" : "transacties"} gecategoriseerd.`
    );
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

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">Categoriseringsregels</h2>
          <button
            className="rounded-full bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white"
            onClick={openAddRule}
          >
            Regel toevoegen
          </button>
        </div>
        <p className="text-sm text-slate-500">
          Een regel koppelt tekst in de omschrijving aan een categorie, bijvoorbeeld
          "Albert Heijn" → Boodschappen.
        </p>

        {showRuleForm && (
          <form
            onSubmit={handleRuleSubmit}
            className="space-y-2 rounded-lg border border-slate-200 bg-white p-3"
          >
            <input
              name="pattern"
              placeholder="Tekst in omschrijving (bijv. Albert Heijn)"
              required
              defaultValue={editingRule?.match_pattern ?? ""}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <select
              name="categoryId"
              required
              defaultValue={editingRule?.category_id ?? ""}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="" disabled>
                Kies een categorie
              </option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {ruleError && <p className="text-sm text-red-600">{ruleError}</p>}
            <div className="flex gap-2">
              <button type="submit" className="flex-1 rounded-full bg-emerald-600 px-4 py-2 text-white">
                Opslaan
              </button>
              <button
                type="button"
                className="rounded-full border border-slate-300 px-4 py-2"
                onClick={() => {
                  setShowRuleForm(false);
                  setEditingRule(null);
                }}
              >
                Annuleren
              </button>
            </div>
          </form>
        )}

        {rules === null && <p className="text-slate-500">Laden...</p>}
        {rules?.length === 0 && <p className="text-slate-500">Nog geen regels.</p>}
        <ul className="space-y-1">
          {rules?.map((r) => (
            <li
              key={r.id}
              className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2"
            >
              <div className="text-sm">
                <span className="font-medium">{r.match_pattern}</span>
                <span className="text-slate-500"> → {r.category_name}</span>
              </div>
              <div className="flex gap-3">
                <button className="text-xs text-slate-500" onClick={() => openEditRule(r)}>
                  Bewerken
                </button>
                <button className="text-xs text-red-600" onClick={() => handleDeleteRule(r.id)}>
                  Verwijderen
                </button>
              </div>
            </li>
          ))}
        </ul>

        {rules && rules.length > 0 && (
          <div className="space-y-1">
            <button
              className="w-full rounded-full border border-emerald-600 px-4 py-2 text-sm font-medium text-emerald-700"
              onClick={handleApplyRules}
            >
              Regels toepassen op bestaande transacties
            </button>
            {applyResult && <p className="text-sm text-slate-500">{applyResult}</p>}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="font-medium">Backup en export</h2>
        <p className="text-sm text-slate-500">
          Een backup is een volledige kopie van al je gegevens, om terug te
          zetten bij een nieuwe installatie. Een export is een leesbaar
          bestand van je transacties, bijvoorbeeld voor een spreadsheet.
        </p>
        <div className="flex flex-col gap-2">
          <a
            href="/api/backup/download"
            className="rounded-full border border-emerald-600 px-4 py-2 text-center text-sm font-medium text-emerald-700"
          >
            Backup downloaden
          </a>
          <a
            href="/api/export/transactions.csv"
            className="rounded-full border border-slate-300 px-4 py-2 text-center text-sm font-medium text-slate-700"
          >
            Transacties exporteren (CSV)
          </a>
          <label className="rounded-full border border-red-300 px-4 py-2 text-center text-sm font-medium text-red-700">
            {restoring ? "Herstellen..." : "Backup herstellen"}
            <input
              type="file"
              accept=".sqlite"
              className="hidden"
              disabled={restoring}
              onChange={handleRestoreFile}
            />
          </label>
          {restoreError && <p className="text-sm text-red-600">{restoreError}</p>}
        </div>
      </section>

      <p className="text-slate-500">Gebruikers beheer je hier binnenkort.</p>

      <section className="space-y-1 border-t border-slate-200 pt-4 text-sm text-slate-400">
        <p>kniep. — Grip op de knip.</p>
        <p>Een prutswerk.-project.</p>
      </section>
    </div>
  );
}

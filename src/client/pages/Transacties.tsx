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

interface Transaction {
  id: number;
  date: string;
  amount_cents: number;
  type: "income" | "expense" | "transfer";
  description: string | null;
  account_id: number;
  account_name: string;
  category_id: number | null;
  category_name: string | null;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function Transacties() {
  const [transactions, setTransactions] = useState<Transaction[] | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [formType, setFormType] = useState<"income" | "expense" | "transfer">("expense");
  const [error, setError] = useState<string | null>(null);

  function loadTransactions() {
    apiFetch<Transaction[]>("/api/transactions").then(setTransactions);
  }

  useEffect(() => {
    loadTransactions();
    apiFetch<Account[]>("/api/accounts").then(setAccounts);
    apiFetch<Category[]>("/api/categories").then(setCategories);
  }, []);

  function openAddForm() {
    setEditing(null);
    setFormType("expense");
    setShowForm(true);
    setError(null);
  }

  function openEditForm(t: Transaction) {
    setEditing(t);
    setFormType(t.type);
    setShowForm(true);
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    const categoryIdRaw = form.get("categoryId");
    const payload = {
      accountId: Number(form.get("accountId")),
      categoryId: categoryIdRaw ? Number(categoryIdRaw) : null,
      date: form.get("date"),
      amount: form.get("amount"),
      type: form.get("type"),
      direction: form.get("direction") || undefined,
      description: form.get("description") || "",
    };

    try {
      if (editing) {
        await apiFetch(`/api/transactions/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/api/transactions", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      setShowForm(false);
      setEditing(null);
      loadTransactions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Er ging iets mis");
    }
  }

  async function handleDelete(id: number) {
    await apiFetch(`/api/transactions/${id}`, { method: "DELETE" });
    loadTransactions();
  }

  const noAccounts = accounts.length === 0;

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Transacties</h1>
        <button
          className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          onClick={openAddForm}
          disabled={noAccounts}
        >
          Transactie toevoegen
        </button>
      </div>

      {noAccounts && (
        <p className="text-slate-500">
          Voeg eerst een rekening toe bij Instellingen voordat je transacties kunt
          vastleggen.
        </p>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="space-y-2 rounded-lg border border-slate-200 bg-white p-3"
        >
          <select
            name="type"
            value={formType}
            onChange={(e) => setFormType(e.target.value as typeof formType)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          >
            <option value="expense">Uitgave</option>
            <option value="income">Inkomen</option>
            <option value="transfer">Overboeking</option>
          </select>
          {formType === "transfer" && (
            <select
              name="direction"
              defaultValue={editing?.amount_cents && editing.amount_cents > 0 ? "in" : "out"}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="out">Geld gaat van deze rekening af</option>
              <option value="in">Geld komt op deze rekening binnen</option>
            </select>
          )}
          <input
            name="amount"
            placeholder="Bedrag (bijv. 12,34)"
            required
            defaultValue={
              editing ? (Math.abs(editing.amount_cents) / 100).toFixed(2).replace(".", ",") : ""
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
          <input
            name="date"
            type="date"
            required
            defaultValue={editing?.date ?? todayIso()}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
          <select
            name="accountId"
            required
            defaultValue={editing?.account_id ?? accounts[0]?.id}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <select
            name="categoryId"
            defaultValue={editing?.category_id ?? ""}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          >
            <option value="">Geen categorie</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            name="description"
            placeholder="Omschrijving (optioneel)"
            defaultValue={editing?.description ?? ""}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" className="flex-1 rounded-full bg-emerald-600 px-4 py-2 text-white">
              Opslaan
            </button>
            <button
              type="button"
              className="rounded-full border border-slate-300 px-4 py-2"
              onClick={() => {
                setShowForm(false);
                setEditing(null);
              }}
            >
              Annuleren
            </button>
          </div>
        </form>
      )}

      {transactions === null && <p className="text-slate-500">Laden...</p>}
      {transactions?.length === 0 && !noAccounts && (
        <p className="text-slate-500">Nog geen transacties.</p>
      )}
      <ul className="space-y-1">
        {transactions?.map((t) => (
          <li
            key={t.id}
            className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2"
          >
            <div>
              <div className="font-medium">
                {t.description || t.category_name || "Transactie"}
              </div>
              <div className="text-xs text-slate-500">
                {t.date} · {t.account_name}
                {t.category_name && ` · ${t.category_name}`}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div
                className={
                  t.amount_cents < 0 ? "font-medium text-red-600" : "font-medium text-emerald-600"
                }
              >
                {formatCents(t.amount_cents)}
              </div>
              <button className="text-xs text-slate-500" onClick={() => openEditForm(t)}>
                Bewerken
              </button>
              <button className="text-xs text-red-600" onClick={() => handleDelete(t.id)}>
                Verwijderen
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

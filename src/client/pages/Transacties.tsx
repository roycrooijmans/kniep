import { useEffect, useState } from "react";
import { apiFetch } from "../lib/api.js";
import { formatCents } from "../lib/money.js";
import { suggestRulePattern } from "../lib/categoryRules.js";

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

interface ImportRow {
  date: string;
  description: string;
  amountCents: number;
  type: "income" | "expense";
  duplicateStatus: "none" | "likely" | "possible";
  suggestedCategoryId: number | null;
}

function duplicateLabel(status: ImportRow["duplicateStatus"]): string | null {
  if (status === "likely") return "waarschijnlijk al geïmporteerd";
  if (status === "possible") return "mogelijk duplicaat, controleer";
  return null;
}

function importErrorMessage(code: string): string {
  if (code === "unrecognized_format") {
    return "Dit bestand lijkt geen ING-exportbestand te zijn (verwachte kolommen ontbreken).";
  }
  if (code === "empty_file") return "Dit bestand is leeg.";
  return "Kon het bestand niet verwerken.";
}

export default function Transacties() {
  const [transactions, setTransactions] = useState<Transaction[] | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [formType, setFormType] = useState<"income" | "expense" | "transfer">("expense");
  const [formCategoryId, setFormCategoryId] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showImport, setShowImport] = useState(false);
  const [importAccountId, setImportAccountId] = useState<number | null>(null);
  const [importRows, setImportRows] = useState<ImportRow[] | null>(null);
  const [importIncluded, setImportIncluded] = useState<boolean[]>([]);
  const [importCategoryIds, setImportCategoryIds] = useState<(number | null)[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const [importDone, setImportDone] = useState<number | null>(null);
  const [newCategoryRow, setNewCategoryRow] = useState<number | null>(null);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryError, setNewCategoryError] = useState<string | null>(null);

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
    setFormCategoryId("");
    setFormDescription("");
    setRemember(false);
    setShowForm(true);
    setError(null);
  }

  function openEditForm(t: Transaction) {
    setEditing(t);
    setFormType(t.type);
    setFormCategoryId(t.category_id?.toString() ?? "");
    setFormDescription(t.description ?? "");
    setRemember(false);
    setShowForm(true);
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    const categoryIdRaw = form.get("categoryId");
    const rememberPatternRaw = form.get("rememberPattern");
    const payload = {
      accountId: Number(form.get("accountId")),
      categoryId: categoryIdRaw ? Number(categoryIdRaw) : null,
      date: form.get("date"),
      amount: form.get("amount"),
      type: form.get("type"),
      direction: form.get("direction") || undefined,
      description: form.get("description") || "",
      rememberPattern: remember && rememberPatternRaw ? String(rememberPatternRaw) : undefined,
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

  function openImport() {
    setShowImport(true);
    setImportAccountId(accounts[0]?.id ?? null);
    setImportRows(null);
    setImportIncluded([]);
    setImportCategoryIds([]);
    setImportError(null);
    setImportDone(null);
  }

  function closeImport() {
    setShowImport(false);
    setImportRows(null);
    setImportIncluded([]);
    setImportCategoryIds([]);
    setImportError(null);
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || importAccountId === null) return;
    setImportError(null);
    setImportDone(null);

    const csvText = await file.text();
    try {
      const { rows } = await apiFetch<{ rows: ImportRow[] }>("/api/import/ing/preview", {
        method: "POST",
        body: JSON.stringify({ accountId: importAccountId, csvText }),
      });
      setImportRows(rows);
      setImportIncluded(rows.map((r) => r.duplicateStatus !== "likely"));
      setImportCategoryIds(rows.map((r) => r.suggestedCategoryId));
    } catch (err) {
      setImportRows(null);
      setImportError(importErrorMessage(err instanceof Error ? err.message : ""));
    }
  }

  async function handleConfirmImport() {
    if (!importRows || importAccountId === null) return;
    const rows = importRows
      .map((r, i) => ({ row: r, categoryId: importCategoryIds[i] ?? null, included: importIncluded[i] }))
      .filter((r) => r.included);
    if (rows.length === 0) return;
    try {
      const result = await apiFetch<{ imported: number }>("/api/import/ing/confirm", {
        method: "POST",
        body: JSON.stringify({
          accountId: importAccountId,
          rows: rows.map(({ row, categoryId }) => ({
            date: row.date,
            description: row.description,
            amountCents: row.amountCents,
            type: row.type,
            categoryId,
          })),
        }),
      });
      setImportRows(null);
      setImportIncluded([]);
      setImportCategoryIds([]);
      setImportDone(result.imported);
      loadTransactions();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Importeren mislukt");
    }
  }

  function openNewCategoryForRow(i: number) {
    setNewCategoryRow(i);
    setNewCategoryName("");
    setNewCategoryError(null);
  }

  async function handleCreateCategoryForRow(i: number) {
    setNewCategoryError(null);
    try {
      const created = await apiFetch<{ id: number; name: string }>("/api/categories", {
        method: "POST",
        body: JSON.stringify({ name: newCategoryName }),
      });
      setCategories((prev) =>
        [...prev, { id: created.id, name: created.name }].sort((a, b) => a.name.localeCompare(b.name))
      );
      setImportCategoryIds((prev) => {
        const next = [...prev];
        next[i] = created.id;
        return next;
      });
      setNewCategoryRow(null);
    } catch (err) {
      setNewCategoryError(err instanceof Error ? err.message : "Aanmaken mislukt");
    }
  }

  const noAccounts = accounts.length === 0;

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Transacties</h1>
        <div className="flex gap-2">
          <button
            className="rounded-full border border-emerald-600 px-4 py-2 text-sm font-medium text-emerald-700 disabled:opacity-50"
            onClick={openImport}
            disabled={noAccounts}
          >
            CSV importeren
          </button>
          <button
            className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            onClick={openAddForm}
            disabled={noAccounts}
          >
            Transactie toevoegen
          </button>
        </div>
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
            value={formCategoryId}
            onChange={(e) => setFormCategoryId(e.target.value)}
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
            value={formDescription}
            onChange={(e) => setFormDescription(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
          {formCategoryId !== "" && formDescription.trim() !== "" && (
            <div className="space-y-1 rounded-lg bg-slate-50 p-2">
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
                Onthoud deze keuze voor vergelijkbare transacties
              </label>
              {remember && (
                <input
                  name="rememberPattern"
                  key={formCategoryId}
                  defaultValue={suggestRulePattern(formDescription)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              )}
            </div>
          )}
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

      {showImport && (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between">
            <h2 className="font-medium">CSV importeren (ING)</h2>
            <button className="text-xs text-slate-500" onClick={closeImport}>
              Sluiten
            </button>
          </div>

          <select
            value={importAccountId ?? ""}
            onChange={(e) => setImportAccountId(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <input type="file" accept=".csv" onChange={handleFileSelected} />

          {importError && <p className="text-sm text-red-600">{importError}</p>}

          {importDone !== null && (
            <p className="text-sm text-emerald-700">{importDone} transacties geïmporteerd.</p>
          )}

          {importRows && importRows.length === 0 && (
            <p className="text-sm text-slate-500">Geen transacties gevonden in dit bestand.</p>
          )}

          {importRows && importRows.length > 0 && (
            <>
              <p className="text-sm text-slate-500">
                {importRows.length} transacties gevonden,{" "}
                {importIncluded.filter(Boolean).length} geselecteerd om te importeren.
              </p>
              <ul className="max-h-80 space-y-1 overflow-y-auto">
                {importRows.map((r, i) => {
                  const label = duplicateLabel(r.duplicateStatus);
                  return (
                    <li
                      key={i}
                      className={
                        "flex items-center gap-2 rounded-lg border px-3 py-2 " +
                        (label ? "border-amber-200 bg-amber-50" : "border-slate-200")
                      }
                    >
                      <input
                        type="checkbox"
                        checked={importIncluded[i] ?? false}
                        onChange={(e) =>
                          setImportIncluded((prev) => {
                            const next = [...prev];
                            next[i] = e.target.checked;
                            return next;
                          })
                        }
                      />
                      <div className="flex-1">
                        <div className="text-sm">{r.description || "(geen omschrijving)"}</div>
                        <div className="text-xs text-slate-500">
                          {r.date}
                          {label && <span className="text-amber-700"> · {label}</span>}
                        </div>
                        {r.type === "expense" && newCategoryRow !== i && (
                          <select
                            value={importCategoryIds[i] ?? ""}
                            onChange={(e) => {
                              if (e.target.value === "__new__") {
                                openNewCategoryForRow(i);
                                return;
                              }
                              setImportCategoryIds((prev) => {
                                const next = [...prev];
                                next[i] = e.target.value ? Number(e.target.value) : null;
                                return next;
                              });
                            }}
                            className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs"
                          >
                            <option value="">Geen categorie</option>
                            {categories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                            <option value="__new__">+ Nieuwe categorie...</option>
                          </select>
                        )}
                        {r.type === "expense" && newCategoryRow === i && (
                          <div className="mt-1 flex items-center gap-1">
                            <input
                              autoFocus
                              value={newCategoryName}
                              onChange={(e) => setNewCategoryName(e.target.value)}
                              placeholder="Naam nieuwe categorie"
                              className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                            />
                            <button
                              type="button"
                              className="shrink-0 text-xs text-emerald-600"
                              onClick={() => handleCreateCategoryForRow(i)}
                            >
                              Toevoegen
                            </button>
                            <button
                              type="button"
                              className="shrink-0 text-xs text-slate-400"
                              onClick={() => setNewCategoryRow(null)}
                            >
                              Annuleren
                            </button>
                          </div>
                        )}
                        {newCategoryRow === i && newCategoryError && (
                          <p className="mt-1 text-xs text-red-600">{newCategoryError}</p>
                        )}
                      </div>
                      <div
                        className={
                          r.type === "expense" ? "text-sm text-red-600" : "text-sm text-emerald-600"
                        }
                      >
                        {formatCents(r.type === "expense" ? -r.amountCents : r.amountCents)}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <button
                className="w-full rounded-full bg-emerald-600 px-4 py-2 text-white disabled:opacity-50"
                onClick={handleConfirmImport}
                disabled={importIncluded.every((v) => !v)}
              >
                Importeren
              </button>
            </>
          )}
        </div>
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

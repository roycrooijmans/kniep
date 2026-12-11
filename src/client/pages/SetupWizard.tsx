import { useEffect, useState } from "react";
import { apiFetch } from "../lib/api.js";

interface Props {
  onDone: () => void;
}

interface Category {
  id: number;
  name: string;
}

type Step = "accounts" | "categories" | "budgets" | "lasten";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function SetupWizard({ onDone }: Props) {
  const [step, setStep] = useState<Step>("accounts");

  // Stap 1: rekeningen.
  const [accountCount, setAccountCount] = useState(0);
  const [accountName, setAccountName] = useState("");
  const [accountType, setAccountType] = useState<"checking" | "savings">("checking");
  const [accountBalance, setAccountBalance] = useState("0");
  const [accountError, setAccountError] = useState<string | null>(null);

  // Stap 2: categorieën.
  const [categories, setCategories] = useState<Category[]>([]);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [categoryError, setCategoryError] = useState<string | null>(null);

  // Stap 3: budget per potje.
  const [budgetAmounts, setBudgetAmounts] = useState<Record<number, string>>({});
  const [budgetError, setBudgetError] = useState<string | null>(null);

  // Stap 4: vaste lasten.
  const [itemCount, setItemCount] = useState(0);
  const [itemDescription, setItemDescription] = useState("");
  const [itemAmount, setItemAmount] = useState("");
  const [itemCategoryId, setItemCategoryId] = useState("");
  const [itemRecurrence, setItemRecurrence] = useState<"monthly" | "once">("monthly");
  const [itemDueDate, setItemDueDate] = useState(todayIso());
  const [itemError, setItemError] = useState<string | null>(null);

  useEffect(() => {
    if (step === "categories") {
      apiFetch<Category[]>("/api/categories").then(setCategories);
    }
  }, [step]);

  async function handleAddAccount() {
    setAccountError(null);
    try {
      await apiFetch("/api/accounts", {
        method: "POST",
        body: JSON.stringify({
          name: accountName,
          type: accountType,
          inBudget: true,
          openingBalance: accountBalance || "0",
        }),
      });
      setAccountCount((n) => n + 1);
      setAccountName("");
      setAccountType("checking");
      setAccountBalance("0");
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : "Rekening toevoegen is mislukt");
    }
  }

  async function handleArchiveCategory(id: number) {
    await apiFetch(`/api/categories/${id}/archive`, { method: "PATCH" });
    setCategories((prev) => prev.filter((c) => c.id !== id));
    setBudgetAmounts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  async function handleAddCategory() {
    setCategoryError(null);
    try {
      const created = await apiFetch<{ id: number; name: string }>("/api/categories", {
        method: "POST",
        body: JSON.stringify({ name: newCategoryName }),
      });
      setCategories((prev) => [...prev, { id: created.id, name: created.name }]);
      setNewCategoryName("");
    } catch (err) {
      setCategoryError(err instanceof Error ? err.message : "Aanmaken mislukt");
    }
  }

  async function handleFinishBudgets() {
    setBudgetError(null);
    const lines = Object.entries(budgetAmounts)
      .filter(([, amount]) => amount.trim() !== "")
      .map(([categoryId, amount]) => ({ categoryId: Number(categoryId), amount }));
    try {
      await apiFetch("/api/budget/template", {
        method: "PUT",
        body: JSON.stringify({ lines }),
      });
      setStep("lasten");
    } catch (err) {
      setBudgetError(err instanceof Error ? err.message : "Opslaan is mislukt");
    }
  }

  async function handleAddItem() {
    setItemError(null);
    try {
      await apiFetch("/api/planned-items", {
        method: "POST",
        body: JSON.stringify({
          description: itemDescription,
          amount: itemAmount,
          categoryId: itemCategoryId ? Number(itemCategoryId) : null,
          recurrence: itemRecurrence,
          nextDueDate: itemDueDate,
        }),
      });
      setItemCount((n) => n + 1);
      setItemDescription("");
      setItemAmount("");
      setItemCategoryId("");
      setItemRecurrence("monthly");
      setItemDueDate(todayIso());
    } catch (err) {
      setItemError(err instanceof Error ? err.message : "Toevoegen is mislukt");
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-3">
        <h1 className="text-xl font-semibold">kniep. instellen</h1>

        {step === "accounts" && (
          <>
            <p className="text-sm text-slate-500">
              Welke rekening(en) wil je bijhouden? Voeg er minstens één toe.
            </p>
            <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
              <input
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder="Naam (bijv. Betaalrekening)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
              <select
                value={accountType}
                onChange={(e) => setAccountType(e.target.value as "checking" | "savings")}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="checking">Betaalrekening</option>
                <option value="savings">Spaarrekening</option>
              </select>
              <input
                value={accountBalance}
                onChange={(e) => setAccountBalance(e.target.value)}
                placeholder="Startsaldo (bijv. 1234,56)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
              {accountError && <p className="text-sm text-red-600">{accountError}</p>}
              <button
                type="button"
                disabled={!accountName.trim()}
                onClick={handleAddAccount}
                className="w-full rounded-full bg-emerald-600 px-4 py-2 text-white disabled:opacity-50"
              >
                + Rekening toevoegen
              </button>
            </div>
            {accountCount > 0 && (
              <p className="text-sm text-slate-500">
                {accountCount} {accountCount === 1 ? "rekening" : "rekeningen"} toegevoegd.
              </p>
            )}
            <button
              type="button"
              disabled={accountCount === 0}
              onClick={() => setStep("categories")}
              className="w-full rounded-full bg-emerald-600 px-4 py-3 text-white disabled:opacity-50"
            >
              Volgende
            </button>
          </>
        )}

        {step === "categories" && (
          <>
            <p className="text-sm text-slate-500">
              Dit zijn de categorieën die we voor je hebben klaargezet. Zet uit wat je niet
              gebruikt, of voeg je eigen categorie toe.
            </p>
            <ul className="space-y-1 rounded-lg border border-slate-200 bg-white p-3">
              {categories.map((c) => (
                <li key={c.id} className="flex items-center justify-between">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked
                      onChange={() => handleArchiveCategory(c.id)}
                    />
                    {c.name}
                  </label>
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <input
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="Eigen categorie"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2"
              />
              <button
                type="button"
                disabled={!newCategoryName.trim()}
                onClick={handleAddCategory}
                className="rounded-full bg-emerald-600 px-4 py-2 text-white disabled:opacity-50"
              >
                Toevoegen
              </button>
            </div>
            {categoryError && <p className="text-sm text-red-600">{categoryError}</p>}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStep("budgets")}
                className="flex-1 rounded-full bg-emerald-600 px-4 py-3 text-white"
              >
                Volgende
              </button>
              <button
                type="button"
                onClick={() => setStep("budgets")}
                className="flex-1 rounded-full border border-slate-300 px-4 py-3"
              >
                Overslaan
              </button>
            </div>
          </>
        )}

        {step === "budgets" && (
          <>
            <p className="text-sm text-slate-500">
              Hoeveel wil je per maand per potje besteden? Laat leeg om nu geen budget te zetten.
            </p>
            <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
              {categories.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2">
                  <span className="text-sm">{c.name}</span>
                  <input
                    value={budgetAmounts[c.id] ?? ""}
                    onChange={(e) =>
                      setBudgetAmounts((prev) => ({ ...prev, [c.id]: e.target.value }))
                    }
                    placeholder="0,00"
                    className="w-28 rounded-lg border border-slate-300 px-2 py-1 text-right"
                  />
                </div>
              ))}
              {categories.length === 0 && (
                <p className="text-sm text-slate-500">Geen categorieën meer over.</p>
              )}
            </div>
            {budgetError && <p className="text-sm text-red-600">{budgetError}</p>}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleFinishBudgets}
                className="flex-1 rounded-full bg-emerald-600 px-4 py-3 text-white"
              >
                Volgende
              </button>
              <button
                type="button"
                onClick={() => setStep("lasten")}
                className="flex-1 rounded-full border border-slate-300 px-4 py-3"
              >
                Overslaan
              </button>
            </div>
          </>
        )}

        {step === "lasten" && (
          <>
            <p className="text-sm text-slate-500">
              Vaste lasten zoals huur, verzekeringen of abonnementen. Nog niet
              betaalde items trekken we straks af van wat je nog kunt besteden.
            </p>
            <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
              <input
                value={itemDescription}
                onChange={(e) => setItemDescription(e.target.value)}
                placeholder="Omschrijving (bijv. Hypotheek)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
              <input
                value={itemAmount}
                onChange={(e) => setItemAmount(e.target.value)}
                placeholder="Bedrag (bijv. 150,00)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
              <select
                value={itemCategoryId}
                onChange={(e) => setItemCategoryId(e.target.value)}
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
                value={itemRecurrence}
                onChange={(e) => setItemRecurrence(e.target.value as "monthly" | "once")}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="monthly">Elke maand</option>
                <option value="once">Eenmalig</option>
              </select>
              <label className="block text-sm text-slate-600">
                Volgende vervaldatum
                <input
                  type="date"
                  value={itemDueDate}
                  onChange={(e) => setItemDueDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
              {itemError && <p className="text-sm text-red-600">{itemError}</p>}
              <button
                type="button"
                disabled={!itemDescription.trim() || !itemAmount.trim()}
                onClick={handleAddItem}
                className="w-full rounded-full bg-emerald-600 px-4 py-2 text-white disabled:opacity-50"
              >
                + Vaste last toevoegen
              </button>
            </div>
            {itemCount > 0 && (
              <p className="text-sm text-slate-500">
                {itemCount} {itemCount === 1 ? "vaste last" : "vaste lasten"} toegevoegd.
              </p>
            )}
            <button
              type="button"
              onClick={onDone}
              className="w-full rounded-full bg-emerald-600 px-4 py-3 text-white"
            >
              Klaar
            </button>
          </>
        )}
      </div>
    </div>
  );
}

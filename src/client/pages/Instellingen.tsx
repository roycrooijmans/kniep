import { useEffect, useState } from "react";
import { apiFetch } from "../lib/api.js";
import { formatCents } from "../lib/money.js";
import { useAuth } from "../lib/useAuth.js";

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

interface HouseholdUser {
  id: number;
  name: string;
  email: string;
}

export default function Instellingen() {
  const { user: currentUser } = useAuth();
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

  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [users, setUsers] = useState<HouseholdUser[] | null>(null);
  const [showUserForm, setShowUserForm] = useState(false);
  const [userError, setUserError] = useState<string | null>(null);

  const [showOwnPasswordForm, setShowOwnPasswordForm] = useState(false);
  const [ownPasswordError, setOwnPasswordError] = useState<string | null>(null);
  const [ownPasswordDone, setOwnPasswordDone] = useState(false);

  const [resetUserId, setResetUserId] = useState<number | null>(null);
  const [resetPasswordError, setResetPasswordError] = useState<string | null>(null);

  function load() {
    apiFetch<Account[]>("/api/accounts").then(setAccounts);
  }

  function loadRules() {
    apiFetch<Rule[]>("/api/rules").then(setRules);
  }

  function loadUsers() {
    apiFetch<HouseholdUser[]>("/api/users").then(setUsers);
  }

  useEffect(() => {
    load();
    loadRules();
    loadUsers();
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

  async function handleAddUser(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setUserError(null);
    const form = new FormData(e.currentTarget);
    try {
      await apiFetch("/api/users", {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          email: form.get("email"),
          password: form.get("password"),
        }),
      });
      setShowUserForm(false);
      loadUsers();
    } catch (err) {
      setUserError(err instanceof Error ? err.message : "Toevoegen is mislukt");
    }
  }

  async function handleChangeOwnPassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setOwnPasswordError(null);
    const form = new FormData(e.currentTarget);
    try {
      await apiFetch("/api/users/me/password", {
        method: "PATCH",
        body: JSON.stringify({
          currentPassword: form.get("currentPassword"),
          newPassword: form.get("newPassword"),
        }),
      });
      setShowOwnPasswordForm(false);
      setOwnPasswordDone(true);
      e.currentTarget.reset();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Wijzigen is mislukt";
      setOwnPasswordError(
        message === "invalid_current_password" ? "Huidig wachtwoord is onjuist." : message
      );
    }
  }

  async function handleResetUserPassword(e: React.FormEvent<HTMLFormElement>, id: number) {
    e.preventDefault();
    setResetPasswordError(null);
    const form = new FormData(e.currentTarget);
    try {
      await apiFetch(`/api/users/${id}/password`, {
        method: "PATCH",
        body: JSON.stringify({ newPassword: form.get("newPassword") }),
      });
      setResetUserId(null);
    } catch (err) {
      setResetPasswordError(err instanceof Error ? err.message : "Resetten is mislukt");
    }
  }

  async function handleDeleteUser(id: number) {
    if (!window.confirm("Deze gebruiker verwijderen? Die kan daarna niet meer inloggen.")) return;
    await apiFetch(`/api/users/${id}`, { method: "DELETE" });
    loadUsers();
  }

  async function handleDeleteHousehold() {
    if (
      !window.confirm(
        "Dit verwijdert je hele huishouden, inclusief alle rekeningen, transacties en budget. Dit kan niet ongedaan worden gemaakt. Doorgaan?"
      )
    ) {
      return;
    }

    setDeleteError(null);
    setDeleting(true);
    try {
      await apiFetch("/api/household", { method: "DELETE" });
      window.location.reload();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Verwijderen is mislukt");
      setDeleting(false);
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
            href="api/backup/download"
            className="rounded-full border border-emerald-600 px-4 py-2 text-center text-sm font-medium text-emerald-700"
          >
            Backup downloaden
          </a>
          <a
            href="api/export/transactions.csv"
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

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">Gebruikers</h2>
          <button
            className="rounded-full bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white"
            onClick={() => setShowUserForm((v) => !v)}
          >
            {showUserForm ? "Annuleren" : "Gebruiker toevoegen"}
          </button>
        </div>
        <p className="text-sm text-slate-500">
          Iedereen in je huishouden logt in met zijn of haar eigen account.
        </p>

        {showUserForm && (
          <form onSubmit={handleAddUser} className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
            <input
              name="name"
              placeholder="Naam"
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              name="email"
              type="email"
              placeholder="E-mailadres"
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              name="password"
              type="password"
              placeholder="Wachtwoord"
              required
              minLength={8}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            {userError && <p className="text-sm text-red-600">{userError}</p>}
            <button type="submit" className="w-full rounded-full bg-emerald-600 px-4 py-2 text-white">
              Opslaan
            </button>
          </form>
        )}

        {users === null && <p className="text-slate-500">Laden...</p>}
        <ul className="space-y-1">
          {users?.map((u) => (
            <li
              key={u.id}
              className="space-y-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-medium">
                    {u.name}
                    {u.id === currentUser?.id && (
                      <span className="ml-1 text-xs text-slate-400">(jij)</span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500">{u.email}</div>
                </div>
                <div className="flex gap-3">
                  {u.id !== currentUser?.id && (
                    <button
                      className="text-xs text-slate-500"
                      onClick={() => {
                        setResetUserId(u.id);
                        setResetPasswordError(null);
                      }}
                    >
                      Wachtwoord resetten
                    </button>
                  )}
                  {u.id !== currentUser?.id && users.length > 1 && (
                    <button className="text-xs text-red-600" onClick={() => handleDeleteUser(u.id)}>
                      Verwijderen
                    </button>
                  )}
                </div>
              </div>
              {resetUserId === u.id && (
                <form
                  onSubmit={(e) => handleResetUserPassword(e, u.id)}
                  className="space-y-2 border-t border-slate-100 pt-2"
                >
                  <input
                    name="newPassword"
                    type="password"
                    placeholder="Nieuw wachtwoord"
                    required
                    minLength={8}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  {resetPasswordError && (
                    <p className="text-sm text-red-600">{resetPasswordError}</p>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="flex-1 rounded-full bg-emerald-600 px-3 py-1.5 text-sm text-white"
                    >
                      Opslaan
                    </button>
                    <button
                      type="button"
                      className="rounded-full border border-slate-300 px-3 py-1.5 text-sm"
                      onClick={() => setResetUserId(null)}
                    >
                      Annuleren
                    </button>
                  </div>
                </form>
              )}
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-between pt-2">
          <h3 className="text-sm font-medium text-slate-600">Mijn wachtwoord</h3>
          <button
            className="text-xs text-slate-500"
            onClick={() => {
              setShowOwnPasswordForm((v) => !v);
              setOwnPasswordDone(false);
            }}
          >
            {showOwnPasswordForm ? "Annuleren" : "Wijzigen"}
          </button>
        </div>
        {ownPasswordDone && <p className="text-sm text-emerald-700">Wachtwoord gewijzigd.</p>}
        {showOwnPasswordForm && (
          <form
            onSubmit={handleChangeOwnPassword}
            className="space-y-2 rounded-lg border border-slate-200 bg-white p-3"
          >
            <input
              name="currentPassword"
              type="password"
              placeholder="Huidig wachtwoord"
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              name="newPassword"
              type="password"
              placeholder="Nieuw wachtwoord"
              required
              minLength={8}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            {ownPasswordError && <p className="text-sm text-red-600">{ownPasswordError}</p>}
            <button type="submit" className="w-full rounded-full bg-emerald-600 px-4 py-2 text-white">
              Opslaan
            </button>
          </form>
        )}
      </section>

      <section className="space-y-2 rounded-lg border border-red-300 bg-red-50 p-3">
        <h2 className="font-medium text-red-800">Gevarenzone</h2>
        <p className="text-sm text-red-700">
          Hiermee verwijder je je huishouden en alle bijbehorende rekeningen,
          transacties en budget definitief. Handig om een testhuishouden op te
          ruimen. Maak eerst een backup als je twijfelt.
        </p>
        <input
          value={deleteConfirmText}
          onChange={(e) => setDeleteConfirmText(e.target.value)}
          placeholder='Typ "VERWIJDEREN" om te bevestigen'
          className="w-full rounded-lg border border-red-300 px-3 py-2"
        />
        {deleteError && <p className="text-sm text-red-700">{deleteError}</p>}
        <button
          type="button"
          disabled={deleteConfirmText !== "VERWIJDEREN" || deleting}
          onClick={handleDeleteHousehold}
          className="w-full rounded-full bg-red-600 px-4 py-2 text-white disabled:opacity-50"
        >
          {deleting ? "Verwijderen..." : "Huishouden verwijderen"}
        </button>
      </section>

      <section className="space-y-1 border-t border-slate-200 pt-4 text-sm text-slate-400">
        <p>kniep. — Grip op de knip.</p>
        <p>Een prutswerk.-project.</p>
      </section>
    </div>
  );
}

import { useState } from "react";
import { apiFetch } from "../lib/api.js";

interface Props {
  onDone: () => void;
}

export default function Setup({ onDone }: Props) {
  const [mode, setMode] = useState<"login" | "register" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const form = new FormData(e.currentTarget);
    try {
      if (mode === "register") {
        await apiFetch("/api/auth/register", {
          method: "POST",
          body: JSON.stringify({
            householdName: form.get("householdName"),
            name: form.get("name"),
            email: form.get("email"),
            password: form.get("password"),
          }),
        });
      } else {
        await apiFetch("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({
            email: form.get("email"),
            password: form.get("password"),
          }),
        });
      }
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Er ging iets mis");
    } finally {
      setLoading(false);
    }
  }

  if (!mode) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">
        <h1 className="text-3xl font-semibold tracking-tight">kniep.</h1>
        <p className="text-center text-slate-500">
          Grip op de knip. Verdeel je inkomen over potjes en weet wat je nog te
          besteden hebt.
        </p>
        <button
          className="w-full max-w-xs rounded-full bg-emerald-600 px-4 py-3 text-white"
          onClick={() => setMode("register")}
        >
          Huishouden aanmaken
        </button>
        <button
          className="w-full max-w-xs rounded-full border border-slate-300 px-4 py-3"
          onClick={() => setMode("login")}
        >
          Inloggen
        </button>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <form onSubmit={handleSubmit} className="w-full max-w-xs space-y-3">
        <h1 className="text-xl font-semibold">
          {mode === "register" ? "Huishouden aanmaken" : "Inloggen"}
        </h1>
        {mode === "register" && (
          <>
            <input
              name="householdName"
              placeholder="Naam huishouden"
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              name="name"
              placeholder="Jouw naam"
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </>
        )}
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
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-full bg-emerald-600 px-4 py-3 text-white disabled:opacity-50"
        >
          {mode === "register" ? "Aanmaken" : "Inloggen"}
        </button>
        <button type="button" className="w-full text-sm text-slate-500" onClick={() => setMode(null)}>
          Terug
        </button>
      </form>
    </div>
  );
}

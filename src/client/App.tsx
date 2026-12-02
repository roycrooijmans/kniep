import { NavLink, Route, Routes } from "react-router-dom";
import { useAuth } from "./lib/useAuth.js";
import Setup from "./pages/Setup.js";
import Dashboard from "./pages/Dashboard.js";
import Budget from "./pages/Budget.js";
import Transacties from "./pages/Transacties.js";
import Inzicht from "./pages/Inzicht.js";
import Instellingen from "./pages/Instellingen.js";

const navItems = [
  { to: "/", label: "Dashboard" },
  { to: "/budget", label: "Budget" },
  { to: "/transacties", label: "Transacties" },
  { to: "/inzicht", label: "Inzicht" },
];

export default function App() {
  const { user, refetch } = useAuth();

  if (user === undefined) {
    return <div className="flex min-h-screen items-center justify-center">Laden...</div>;
  }

  if (user === null) {
    return <Setup onDone={refetch} />;
  }

  return (
    <div className="flex min-h-screen flex-col pb-16">
      <header className="border-b border-slate-200 bg-white px-4 py-3">
        <span className="font-semibold tracking-tight text-slate-900">kniep.</span>
      </header>
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/budget" element={<Budget />} />
          <Route path="/transacties" element={<Transacties />} />
          <Route path="/inzicht" element={<Inzicht />} />
          <Route path="/instellingen" element={<Instellingen />} />
        </Routes>
      </main>
      <nav className="fixed bottom-0 left-0 right-0 flex border-t border-slate-200 bg-white">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex-1 py-3 text-center text-sm ${isActive ? "text-emerald-600 font-medium" : "text-slate-500"}`
            }
          >
            {item.label}
          </NavLink>
        ))}
        <NavLink
          to="/instellingen"
          className={({ isActive }) =>
            `flex-1 py-3 text-center text-sm ${isActive ? "text-emerald-600 font-medium" : "text-slate-500"}`
          }
        >
          Instellingen
        </NavLink>
      </nav>
    </div>
  );
}

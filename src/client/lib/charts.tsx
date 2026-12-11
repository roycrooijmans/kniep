import { useState } from "react";
import { formatCents } from "./money.js";

// Shared building blocks for the app's few charts: a 2-series trend line
// (income vs. expenses over months), a ranked magnitude bar list, and a
// bullet-style spent-vs-budget bar. Kept dependency-free (plain SVG) since
// the app has no chart library and these are small, fixed-shape visuals.

function compactEuro(cents: number): string {
  const amount = cents / 100;
  if (Math.abs(amount) >= 1000) {
    return `€${(amount / 1000).toLocaleString("nl-NL", { maximumFractionDigits: 1 })}k`;
  }
  return `€${Math.round(amount)}`;
}

interface TrendPoint {
  label: string;
  incomeCents: number;
  expensesCents: number;
}

export function TrendLineChart({ points }: { points: TrendPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);

  const width = 320;
  const height = 160;
  const padLeft = 36;
  const padRight = 18;
  const padTop = 10;
  const padBottom = 20;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxValue = Math.max(1, ...points.map((p) => Math.max(p.incomeCents, p.expensesCents))) * 1.15;

  const x = (i: number) => padLeft + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const y = (v: number) => padTop + plotH - (v / maxValue) * plotH;

  const incomePath = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(p.incomeCents)}`).join(" ");
  const expensesPath = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(p.expensesCents)}`).join(" ");

  const gridValues = [0, maxValue / 2, maxValue];
  const last = points[points.length - 1];
  // Beyond ~8 points, labeling every point crowds this chart's narrow width;
  // thin to every 3rd, but always keep the last point even if it doesn't
  // land on that step, so the trend's most recent month is always labeled.
  const labelStep = points.length > 8 ? 3 : 1;
  const lastIndex = points.length - 1;
  const shownIndices = new Set(points.map((_, i) => i).filter((i) => i % labelStep === 0));
  const prevShown = Math.max(0, ...[...shownIndices].filter((i) => i < lastIndex));
  if (lastIndex - prevShown < labelStep) {
    // The nearest shown tick sits too close to the forced last label --
    // drop it so the two don't collide.
    shownIndices.delete(prevShown);
  }
  shownIndices.add(lastIndex);

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Inkomen en uitgaven per maand">
        {gridValues.map((v) => (
          <g key={v}>
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={y(v)}
              y2={y(v)}
              className="stroke-slate-200"
              strokeWidth={1}
            />
            <text x={padLeft - 6} y={y(v) + 3} textAnchor="end" className="fill-slate-400 text-[8px]">
              {compactEuro(v)}
            </text>
          </g>
        ))}

        {points.map((p, i) =>
          shownIndices.has(i) ? (
            <text
              key={p.label}
              x={x(i)}
              y={height - 4}
              textAnchor="middle"
              className="fill-slate-400 text-[8px]"
            >
              {p.label}
            </text>
          ) : null
        )}

        <path d={incomePath} className="stroke-emerald-600" strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d={expensesPath} className="stroke-blue-600" strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />

        {points.map((p, i) => (
          <g key={p.label}>
            <circle cx={x(i)} cy={y(p.incomeCents)} r={2.5} className="fill-emerald-600" />
            <circle cx={x(i)} cy={y(p.expensesCents)} r={2.5} className="fill-blue-600" />
            <rect
              x={x(i) - plotW / Math.max(points.length - 1, 1) / 2}
              y={padTop}
              width={plotW / Math.max(points.length - 1, 1)}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover((h) => (h === i ? null : h))}
            />
            {hover === i && (
              <line x1={x(i)} x2={x(i)} y1={padTop} y2={padTop + plotH} className="stroke-slate-300" strokeWidth={1} />
            )}
          </g>
        ))}
      </svg>

      <div className="mt-1 flex justify-end gap-3 text-[11px]">
        <span className="flex items-center gap-1 text-slate-600">
          <span className="inline-block h-2 w-2 rounded-full bg-emerald-600" /> Inkomen {formatCents(last?.incomeCents ?? 0)}
        </span>
        <span className="flex items-center gap-1 text-slate-600">
          <span className="inline-block h-2 w-2 rounded-full bg-blue-600" /> Uitgaven {formatCents(last?.expensesCents ?? 0)}
        </span>
      </div>

      {hover !== null && points[hover] && (
        <div className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] shadow-sm">
          <div className="font-medium text-slate-700">{points[hover].label}</div>
          <div className="text-emerald-700">Inkomen {formatCents(points[hover].incomeCents)}</div>
          <div className="text-blue-700">Uitgaven {formatCents(points[hover].expensesCents)}</div>
        </div>
      )}
    </div>
  );
}

interface RankedBarItem {
  id: number | string;
  label: string;
  amountCents: number;
}

export function RankedBarChart({ items }: { items: RankedBarItem[] }) {
  const sorted = [...items].sort((a, b) => b.amountCents - a.amountCents);
  const max = Math.max(1, ...sorted.map((i) => i.amountCents));

  return (
    <ul className="space-y-1.5">
      {sorted.map((item) => (
        <li key={item.id} className="flex items-center gap-2 text-sm">
          <span className="w-28 shrink-0 truncate text-slate-600">{item.label}</span>
          <div className="h-3 flex-1 overflow-hidden rounded bg-slate-100">
            <div
              className="h-full rounded bg-blue-600"
              style={{ width: `${Math.max(2, (item.amountCents / max) * 100)}%` }}
            />
          </div>
          <span className="w-16 shrink-0 text-right text-slate-600">{formatCents(item.amountCents)}</span>
        </li>
      ))}
    </ul>
  );
}

interface BudgetBarItem {
  id: number | string;
  label: string;
  spentCents: number;
  allocatedCents: number;
}

export function BudgetBarChart({ items }: { items: BudgetBarItem[] }) {
  return (
    <ul className="space-y-2">
      {items.map((item) => {
        const scale = Math.max(item.spentCents, item.allocatedCents, 1) * 1.1;
        const spentPct = Math.min(100, (item.spentCents / scale) * 100);
        const targetPct = (item.allocatedCents / scale) * 100;
        const over = item.allocatedCents > 0 && item.spentCents > item.allocatedCents;

        return (
          <li key={item.id} className="text-sm">
            <div className="mb-0.5 flex items-center justify-between">
              <span className="text-slate-700">{item.label}</span>
              <span className={over ? "text-red-600" : "text-slate-500"}>
                {formatCents(item.spentCents)}
                {item.allocatedCents > 0 && <> van {formatCents(item.allocatedCents)}</>}
              </span>
            </div>
            <div className="relative h-2.5 overflow-hidden rounded bg-slate-100">
              <div
                className={over ? "h-full rounded bg-red-600" : "h-full rounded bg-blue-600"}
                style={{ width: `${spentPct}%` }}
              />
              {item.allocatedCents > 0 && (
                <div
                  className="absolute top-0 h-full w-[2px] bg-slate-500"
                  style={{ left: `${Math.min(100, targetPct)}%` }}
                />
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

import { useState } from 'react';
import { rupees } from '../../../shared/labels.ts';
import { longDate, shortDate } from '../lib/format.ts';

const W = 640, H = 240, LEFT = 44, RIGHT = 8, TOP = 22, BOTTOM = 28;

function niceMax(n: number) {
  const step = 10 ** Math.floor(Math.log10(Math.max(n, 10)));
  return [1, 1.6, 2, 3, 4, 5, 6, 8, 10].map((m) => m * step).find((m) => m >= n)!;
}

/** Spending per day against the daily budget. One series, so colour carries no extra meaning. */
export function SpendingChart({ days, limit }: { days: { date: string; spent: number }[]; limit: number }) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(limit * 1.1, ...days.map((d) => d.spent)));
  const y = (v: number) => TOP + (H - TOP - BOTTOM) * (1 - v / max);
  const band = (W - LEFT - RIGHT) / days.length;
  const bar = Math.min(24, band * 0.55);
  const hovered = active === null ? null : days[active]!;
  const note = (d: { spent: number }) => (d.spent > limit ? `${rupees(d.spent - limit)} over your daily budget` : d.spent ? `${rupees(limit - d.spent)} under your daily budget` : 'No orders');

  return (
    <figure>
      <div className="relative" onPointerLeave={() => setActive(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="group" aria-label="Spending per day for the last 14 days">
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={LEFT} x2={W - RIGHT} y1={y(max * f)} y2={y(max * f)} stroke="var(--color-line)" />
              <text x={LEFT - 8} y={y(max * f) + 4} textAnchor="end" fontSize="12" fill="var(--color-soft)" className="tabular-nums">{rupees(max * f)}</text>
            </g>
          ))}
          {days.map((d, i) => {
            const x = LEFT + band * i + (band - bar) / 2;
            const top = y(d.spent);
            const r = Math.min(4, y(0) - top);
            return (
              <g key={d.date}>
                {d.spent > 0 && <path d={`M${x} ${y(0)}V${top + r}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}V${y(0)}Z`} fill="var(--color-brand-mark)" opacity={active === null || active === i ? 1 : 0.45} />}
                {i % 3 === 1 && <text x={x + bar / 2} y={H - 8} textAnchor="middle" fontSize="12" fill="var(--color-soft)">{shortDate(d.date)}</text>}
                <rect x={LEFT + band * i} y={TOP} width={band} height={H - TOP - BOTTOM} fill="transparent" tabIndex={0} role="img" aria-label={`${longDate(d.date)}: ${rupees(d.spent)}. ${note(d)}`}
                  onPointerEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} />
              </g>
            );
          })}
          <line x1={LEFT} x2={W - RIGHT} y1={y(limit)} y2={y(limit)} stroke="var(--color-soft)" strokeWidth="1.5" strokeDasharray="6 4" pointerEvents="none" />
          <text x={W - RIGHT} y={y(limit) - 7} textAnchor="end" fontSize="12" fontWeight="600" fill="var(--color-soft)" stroke="var(--color-card)" strokeWidth="4" paintOrder="stroke" pointerEvents="none">Daily budget {rupees(limit)}</text>
        </svg>
        {hovered && active !== null && (
          <div className="pointer-events-none absolute top-0 z-10 w-max max-w-48 -translate-x-1/2 rounded-lg bg-ink px-3 py-2 text-sm text-white shadow-lg"
            style={{ left: `clamp(6rem, ${((LEFT + band * (active + 0.5)) / W) * 100}%, calc(100% - 6rem))` }}>
            <p className="font-bold">{rupees(hovered.spent)}</p><p className="text-white/80">{longDate(hovered.date)}</p><p className="text-white/80">{note(hovered)}</p>
          </div>
        )}
      </div>
      <details className="mt-2 text-sm">
        <summary className="w-fit rounded font-semibold text-brand-ink">Show as a table</summary>
        <table className="mt-2 w-full max-w-sm">
          <thead><tr className="text-left text-soft"><th className="py-1 font-medium">Day</th><th className="py-1 text-right font-medium">Spent</th></tr></thead>
          <tbody>{days.map((d) => <tr key={d.date} className="border-t border-line"><td className="py-1">{longDate(d.date)}</td><td className="py-1 text-right tabular-nums">{rupees(d.spent)}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}

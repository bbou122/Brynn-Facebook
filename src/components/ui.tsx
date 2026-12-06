import type { CSSProperties, ReactNode } from 'react';

export function Card({ children, className = '', style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return <div style={style} className={`card rounded-2xl border border-blush-200/70 bg-white p-5 shadow-sm ${className}`}>{children}</div>;
}

export function Section({ id, title, subtitle, actions, children, className = '' }: {
  id?: string; title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section id={id} className={`space-y-4 ${className}`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-brand-600">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
        </div>
        {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export function Button({ children, onClick, variant = 'secondary', disabled, title, type = 'button' }: {
  children: ReactNode; onClick?: () => void; variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; disabled?: boolean; title?: string; type?: 'button' | 'submit';
}) {
  const styles = {
    primary: 'bg-brand-600 text-white hover:bg-brand-500 shadow-sm disabled:bg-brand-300',
    secondary: 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 shadow-sm disabled:text-slate-400',
    ghost: 'text-slate-600 hover:bg-slate-100',
    danger: 'text-rose-600 hover:bg-rose-50',
  }[variant];
  return (
    <button type={type} title={title} disabled={disabled} onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed ${styles}`}>
      {children}
    </button>
  );
}

export function Badge({ children, tone = 'slate' }: { children: ReactNode; tone?: 'slate' | 'indigo' | 'amber' | 'emerald' | 'rose' }) {
  const t = {
    slate: 'bg-slate-100 text-slate-700',
    indigo: 'bg-brand-50 text-brand-700',
    amber: 'bg-amber-50 text-amber-800',
    emerald: 'bg-emerald-50 text-emerald-700',
    rose: 'bg-rose-50 text-rose-700',
  }[tone];
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${t}`}>{children}</span>;
}

export function Delta({ value, kind = 'pct', invert = false }: { value: number | null; kind?: 'pct' | 'pts'; invert?: boolean }) {
  if (value == null || !Number.isFinite(value)) return <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-500">N/A</span>;
  const up = value > 0;
  const flat = Math.abs(value) < 0.0005;
  const good = invert ? !up : up;
  const color = flat ? 'text-slate-500 bg-slate-100' : good ? 'text-emerald-700 bg-emerald-50' : 'text-rose-700 bg-rose-50';
  const text = kind === 'pts' ? `${(value * 100).toFixed(1)} pts` : `${(Math.abs(value) * 100).toFixed(Math.abs(value) < 0.1 ? 1 : 0)}%`;
  return (
    <span className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums ${color}`}>
      {flat ? '→' : up ? '▲' : '▼'} {kind === 'pts' && up ? '+' : ''}{text}
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">{children}</div>;
}

export function Tabs<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="no-print inline-flex rounded-lg bg-slate-100 p-0.5">
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)}
          className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${value === o.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const COLORS = {
  primary: '#624DA2',
  pink: '#EA088D',
  teal: '#33C1CA',
  lime: '#61BB46',
  sun: '#F5D000',
  chartBg: '#FCE7F3',
  grid: '#f3d3e5',
  muted: '#cbd5e1',
};

/** Light-pink panel behind charts, per the brand brief. */
export function ChartPanel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl bg-blush-100/70 p-3 ${className}`}>{children}</div>;
}

export function NA({ note }: { note?: string }) {
  return <span className="text-slate-400" title={note}>N/A</span>;
}

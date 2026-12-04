const intFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const compactFmt = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const moneyFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export const fmtInt = (n: number | null | undefined) => (n == null ? '–' : intFmt.format(n));
export const fmtCompact = (n: number | null | undefined) => (n == null ? '–' : compactFmt.format(n));
export const fmtMoney = (n: number | null | undefined) => (n == null ? '–' : moneyFmt.format(n));
export const fmtPct = (n: number | null | undefined, digits = 1) => (n == null ? '–' : `${(n * 100).toFixed(digits)}%`);
export const fmtSigned = (n: number | null | undefined) => (n == null ? '–' : `${n > 0 ? '+' : ''}${intFmt.format(n)}`);
export const fmtDist = (n: number | null | undefined) => (n == null ? '–' : `${n > 0 ? '+' : ''}${n}x`);

export function fmtByKind(n: number | null | undefined, kind: 'int' | 'money' | 'pct') {
  return kind === 'money' ? fmtMoney(n) : kind === 'pct' ? fmtPct(n) : fmtInt(n);
}

const intFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const compactFmt = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

const moneyFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export const fmtMoney = (n: number | null | undefined) => (n == null ? '–' : moneyFmt.format(n));
export const fmtInt = (n: number | null | undefined) => (n == null ? '–' : intFmt.format(n));
export const fmtCompact = (n: number | null | undefined) => (n == null ? '–' : compactFmt.format(n));
export const fmtPct = (n: number | null | undefined, digits = 1) => (n == null ? '–' : `${(n * 100).toFixed(digits)}%`);
export const fmtSigned = (n: number | null | undefined) => (n == null ? '–' : `${n > 0 ? '+' : ''}${intFmt.format(n)}`);
export const fmtSec = (n: number | null | undefined) => (n == null ? '–' : `${n.toFixed(n < 10 ? 1 : 0)}s`);

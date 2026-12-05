export const fmtInt = (n) => (n === null || n === undefined || Number.isNaN(n) ? '—' : Math.round(n).toLocaleString('en-US'));
export const fmtMiles = (n) => (n === null || n === undefined || Number.isNaN(n) ? '—' : `${Math.round(n).toLocaleString('en-US')} mi`);
export const fmtK = (n) => (n === null || n === undefined || Number.isNaN(n) ? '—' : n >= 1000 ? `${Math.round(n / 1000)}k` : `${Math.round(n)}`);
export const fmtMoney = (n, masked) => (masked ? '$•••' : n === null || n === undefined || Number.isNaN(n) ? '—' : `$${Math.round(n).toLocaleString('en-US')}`);
export const fmtMoneyK = (n, masked) => (masked ? '$•••' : n === null || n === undefined || Number.isNaN(n) ? '—' : n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${(n / 1000).toFixed(n >= 1e5 ? 0 : 1)}k`);
export const pct = (x, d = 0) => (x === null || x === undefined || Number.isNaN(x) ? '—' : `${(x * 100).toFixed(d)}%`);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmtDate = (s, withYear = false) => { if (!s) return '—'; const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return `${MONTHS[m - 1]} ${d}${withYear ? `, ${y}` : ''}`; };
export const fmtDay = (s) => { if (!s) return '—'; const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }); };
export const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
export const daysBetween = (a, b) => { const t = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((t(b) - t(a)) / 86400000); };
export const todayISO = () => new Date().toISOString().slice(0, 10);

const KEEP = new Set(['LLC', 'INC', 'INC.', 'BMW', 'LTD', 'USA', 'MB', 'GMC', 'VW', 'LTL', 'DLO', 'II', 'III', 'CDJR', 'CJDR']);
export function titleCase(s) {
  if (!s) return '';
  if (/^Seller \d+|^Seller group/.test(s)) return s;
  return String(s).split(/\s+/).map((t, i) => (KEEP.has(t.toUpperCase()) ? t.toUpperCase() : (['OF', 'AND', 'THE'].includes(t.toUpperCase()) && i ? t.toLowerCase() : t.split('-').map((x) => x.charAt(0).toUpperCase() + x.slice(1).toLowerCase()).join('-')))).join(' ');
}
export const modelName = (mk, base) => `${titleCase(mk || '')} ${base && /^[A-Z0-9-]+$/.test(base) && base.length <= 4 ? base : titleCase(base || '')}`.trim();
export const vehicleName = (r) => `${r.year} ${titleCase(r.make || r.mk || '')} ${r.model || r.base || ''}`.trim();
export const median = (a) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return null; const m = (s.length - 1) / 2; return (s[Math.floor(m)] + s[Math.ceil(m)]) / 2; };
export const quantile = (a, q) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return null; const p = (s.length - 1) * q; const lo = Math.floor(p); return s[lo] + (s[Math.ceil(p)] - s[lo]) * (p - lo); };
export const sum = (a) => a.reduce((x, y) => x + (Number.isFinite(y) ? y : 0), 0);
export const countBy = (arr, f) => { const m = {}; for (const x of arr) { const k = f(x); m[k] = (m[k] || 0) + 1; } return m; };
export const groupBy = (arr, f) => { const m = new Map(); for (const x of arr) { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };
export const uid = () => Math.random().toString(36).slice(2, 10);
export const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'dealer';
export const plural = (n, w, p) => `${fmtInt(n)} ${n === 1 ? w : (p || w + 's')}`;
export function storage(key, val) {
  try {
    if (val === undefined) { const v = localStorage.getItem(key); return v === null ? null : JSON.parse(v); }
    localStorage.setItem(key, JSON.stringify(val)); return val;
  } catch { return null; }
}
export const AVATAR_COLORS = ['#2a6fd0', '#1b9a6c', '#7a5bd6', '#c9671f', '#c2457a', '#2b8a9b'];
export const avatarColor = (s) => AVATAR_COLORS[[...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length];
export const initials = (s) => String(s).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

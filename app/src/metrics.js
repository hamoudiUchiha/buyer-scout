// Evaluation and analytics derived from an account bundle. Everything here is computed from the data on screen.
import { median, quantile, countBy, groupBy, sum, daysBetween } from './util.js';
import { inventoryStats, buildProfiles, getBuyerCodes } from './engine.js';

const T = ['A', 'B', 'C', 'D'];

export function derive(bundle) {
  const history = [...bundle.history].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const snapshots = [...bundle.snapshots].sort((a, b) => (a.date < b.date ? -1 : 1));
  const weeks = [...bundle.weeks].sort((a, b) => (a.auction < b.auction ? 1 : -1));
  const latest = snapshots[snapshots.length - 1] || null;
  const units = latest ? latest.units : [];
  const inv = units.length ? inventoryStats(units) : null;
  const prof = history.length ? buildProfiles(history) : null;
  const dates = [...new Set(history.map((h) => h.date))].sort();
  return { history, snapshots, weeks, latest, units, inv, prof, dates, evaluation: evaluate(weeks), sellerMomentum: sellerMomentum(history) };
}

// ---------- evaluation (picks vs actual buys) ----------
export function evaluate(weeks) {
  const graded = weeks.filter((w) => w.purchases && w.purchases.length).sort((a, b) => (a.auction < b.auction ? -1 : 1));
  const perWeek = graded.map((w) => {
    const P = w.purchases; const on = P.filter((p) => p.onList);
    const d = on.map((p) => p.delivered).filter(Boolean);
    const rp = P.map((p) => p.replay).filter(Boolean);
    const rpOn = on.map((p) => p.replay).filter((r) => r && !r.scoredAfterwards);
    const tierCount = (arr) => Object.fromEntries(T.map((t) => [t, arr.filter((x) => x.tier === t).length]));
    const listed = (k) => { const D = w.dist?.[k] || []; return Object.fromEntries(T.map((t, i) => [t, D.filter((x) => x[1] === i).length])); };
    const D = w.dist?.delivered || []; const R = w.dist?.replay || [];
    return {
      auction: w.auction, week: w.week, version: w.version, runListRows: w.runListRows, buys: P.length, onList: on.length,
      delivered: { tiers: tierCount(d), attention: d.filter((x) => x.tier !== 'D').length, runSheet: d.filter((x) => x.onRunSheet).length,
        saved: d.filter((x) => x.saved).length, aging: d.filter((x) => x.aging).length, listed: listed('delivered'),
        runSheetSize: D.filter((x) => x[4]).length, attentionSize: D.filter((x) => x[1] < 3).length, pct: d.map((x) => x.pctRank).filter((x) => x !== null && x !== undefined) },
      replay: R.length ? { tiers: tierCount(rp), tiersOn: tierCount(rpOn), attention: rpOn.filter((x) => x.tier !== 'D').length, runSheet: rpOn.filter((x) => x.onRunSheet).length,
        aging: rp.filter((x) => x.aging).length, listed: listed('replay'), runSheetSize: R.filter((x) => x[4]).length, attentionSize: R.filter((x) => x[1] < 3).length,
        pct: rpOn.map((x) => x.pctRank).filter((x) => x !== null && x !== undefined) } : null,
      knownSeller: P.filter((p) => (p.replay?.sellerClass || p.delivered?.sellerClass || 'UNFAMILIAR') !== 'UNFAMILIAR').length,
      savedListed: D.filter((x) => x[3]).length, savedBought: D.filter((x) => x[3] && x[2]).length,
    };
  });
  const pool = (k) => {
    const rows = {}; const bought = {};
    for (const w of graded) for (const x of w.dist?.[k] || []) { const t = T[x[1]]; rows[t] = (rows[t] || 0) + 1; bought[t] = (bought[t] || 0) + x[2]; }
    return T.map((t) => ({ tier: t, rows: rows[t] || 0, bought: bought[t] || 0, rate: rows[t] ? (bought[t] || 0) / rows[t] : 0 }));
  };
  const tot = (f) => sum(perWeek.map(f));
  const onList = tot((w) => w.onList);
  const summary = {
    auctions: graded.length, rows: tot((w) => w.runListRows), buys: tot((w) => w.buys), onList,
    knownSeller: tot((w) => w.knownSeller),
    delivered: { attention: tot((w) => w.delivered.attention), runSheet: tot((w) => w.delivered.runSheet), attentionSize: tot((w) => w.delivered.attentionSize), runSheetSize: tot((w) => w.delivered.runSheetSize), aging: tot((w) => w.delivered.aging), byTier: pool('delivered'), pct: perWeek.flatMap((w) => w.delivered.pct) },
    replay: perWeek.every((w) => w.replay) ? { attention: tot((w) => w.replay.attention), runSheet: tot((w) => w.replay.runSheet), attentionSize: tot((w) => w.replay.attentionSize), runSheetSize: tot((w) => w.replay.runSheetSize), aging: tot((w) => w.replay.aging), byTier: pool('replay'), pct: perWeek.flatMap((w) => w.replay.pct) } : null,
    savedListed: tot((w) => w.savedListed), savedBought: tot((w) => w.savedBought),
  };
  const lift = (by) => { const a = by.filter((x) => x.tier !== 'D'); const d = by.find((x) => x.tier === 'D'); const ar = sum(a.map((x) => x.bought)) / Math.max(1, sum(a.map((x) => x.rows))); const dr = d && d.rows ? d.bought / d.rows : 0; return { attentionRate: ar, dRate: dr, lift: dr ? ar / dr : null }; };
  summary.delivered.lift = lift(summary.delivered.byTier);
  if (summary.replay) summary.replay.lift = lift(summary.replay.byTier);
  summary.unsavedRate = (() => { let n = 0, b = 0; for (const w of graded) for (const x of w.dist?.delivered || []) if (!x[3]) { n++; b += x[2]; } return n ? b / n : 0; })();
  return { graded, perWeek, summary };
}

// capture curve: share of the dealer's buys found when reviewing the top X% of the run list by Dealer Fit
export function captureCurve(pcts) {
  const s = [...pcts].sort((a, b) => a - b); const n = s.length;
  const pts = [[0, 0]];
  s.forEach((p, i) => { pts.push([p * 100, (i / n) * 100]); pts.push([p * 100, ((i + 1) / n) * 100]); });
  pts.push([100, 100]);
  return pts;
}

// ---------- inventory ----------
export function ageBuckets(units, edges = [15, 30, 60, 90, 120, 180]) {
  const labels = []; let lo = 0;
  for (const e of edges) { labels.push(`${lo}–${e - 1}`); lo = e; }
  labels.push(`${lo}+`);
  const counts = (pred) => { const c = new Array(labels.length).fill(0); for (const u of units) { if (!pred(u) || !Number.isFinite(u.age)) continue; let i = edges.findIndex((e) => u.age < e); if (i < 0) i = edges.length; c[i]++; } return c; };
  return { labels, counts, byBuyer: Object.fromEntries([...getBuyerCodes(), 'UNKNOWN'].map((b) => [b, counts((u) => (u.buyer || 'UNKNOWN') === b)])) };
}

export function snapshotTrend(snapshots) {
  return snapshots.map((s) => {
    const ages = s.units.map((u) => u.age).filter(Number.isFinite);
    const st = s.units.length ? inventoryStats(s.units).base : null;
    return { date: s.date, units: s.units.length, median: st?.median ?? null, p75: st?.p75 ?? null, over90: ages.filter((a) => a > 90).length, over180: ages.filter((a) => a > 180).length, excluded: s.excluded || 0, cost: sum(s.units.map((u) => u.cost)) };
  });
}

export function snapshotDiff(prev, cur) {
  if (!prev || !cur) return null;
  const key = (u) => u.vin || `${u.vin6}|${u.year}`;
  const P = new Map(prev.units.map((u) => [key(u), u])); const C = new Map(cur.units.map((u) => [key(u), u]));
  const left = [...P.entries()].filter(([k]) => !C.has(k)).map(([, u]) => u);
  const added = [...C.entries()].filter(([k]) => !P.has(k)).map(([, u]) => u);
  return { left, added, stayed: cur.units.length - added.length };
}

// ---------- sellers ----------
export function sellerMomentum(history) {
  if (!history.length) return [];
  const last = history[history.length - 1].date;
  const by = groupBy(history, (h) => h.seller);
  return [...by.entries()].map(([s, g]) => ({ seller: s, buys: g.length, dates: new Set(g.map((x) => x.date)).size, recent: g.filter((x) => daysBetween(x.date, last) <= 35).length, last: g[g.length - 1].date }))
    .sort((a, b) => b.recent - a.recent || b.buys - a.buys);
}

export function repeatShareByDate(history) {
  const first = {}; const out = [];
  for (const d of [...new Set(history.map((h) => h.date))].sort()) {
    const day = history.filter((h) => h.date === d);
    const known = day.filter((h) => first[h.seller] && first[h.seller] < d).length;
    out.push({ date: d, buys: day.length, known });
    for (const h of day) if (!first[h.seller]) first[h.seller] = d;
  }
  return out;
}

export function buyerTable(history, units, sellerName) {
  return getBuyerCodes().map((b) => {
    const h = history.filter((x) => x.buyer === b); const u = units.filter((x) => x.buyer === b);
    const top = (arr, f, n = 3) => Object.entries(countBy(arr, f)).sort((x, y) => y[1] - x[1]).slice(0, n);
    return {
      buyer: b, linked: h.length, units: u.length, models: top(h, (x) => x.base), sellers: top(h, (x) => x.seller).map(([s, n]) => [sellerName(s), n]),
      years: h.length ? [quantile(h.map((x) => x.year), 0.25), quantile(h.map((x) => x.year), 0.75)] : null,
      miles: median(h.map((x) => x.miles)), price: median(h.map((x) => x.price)), invAge: median(u.map((x) => x.age)),
      over90: u.filter((x) => x.age > 90).length,
    };
  });
}

// Live insights for the "what the AI is noticing" feed, computed from the current data each time it loads
export function liveInsights(D, sellerName) {
  const out = [];
  if (D.inv) {
    const models = [...D.inv.models.values()].filter((m) => m.units >= 2).sort((a, b) => b.medianAge - a.medianAge);
    const histCount = (k) => D.prof?.prof.get(k)?.purchases || 0;
    const aging = models.filter((m) => m.medianAge > D.inv.agingLine).slice(0, 3);
    if (aging.length) out.push({ kind: 'inventory', severity: 'medium', title: `${aging.length} model lines are aging in stock`, body: aging.map((m) => `${m.base} (${m.units} units, median ${Math.round(m.medianAge)}d, ${histCount(m.key)} past buys)`).join('; ') + `. The aging line is ${Math.round(D.inv.agingLine)} days (1.5x the lot median).` });
    const heavy = [...D.inv.models.values()].filter((m) => m.units >= 4).sort((a, b) => b.units - a.units).slice(0, 3);
    if (heavy.length) out.push({ kind: 'inventory', severity: 'info', title: 'Heaviest concentration', body: heavy.map((m) => `${m.base}: ${m.units} units`).join(', ') + '. New buys of these lines get HIGH inventory pressure and drop a tier.' });
  }
  const sm = D.sellerMomentum.filter((s) => s.recent >= 3).slice(0, 3);
  if (sm.length) out.push({ kind: 'seller', severity: 'info', title: 'Sellers with momentum (last 5 weeks)', body: sm.map((s) => `${sellerName(s.seller)}: ${s.recent} recent buys (${s.buys} total on ${s.dates} dates)`).join('; ') + '.' });
  const gaps = [];
  for (let i = 1; i < D.dates.length; i++) if (daysBetween(D.dates[i - 1], D.dates[i]) > 7) gaps.push([D.dates[i - 1], D.dates[i]]);
  if (gaps.length) out.push({ kind: 'data', severity: 'medium', title: 'Gaps in purchase history', body: gaps.map(([a, b]) => `no purchase file between ${a} and ${b}`).join('; ') + '. Seller and model recency are understated after a gap.' });
  return out;
}

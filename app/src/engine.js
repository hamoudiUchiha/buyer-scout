// Buyer Scout scoring engine, v2.3. Port of saa-scout-scripts/engine.py (score_week + buyer_fit) so new weeks can be
// scored in the browser. Parity with the Python engine is checked by test/parity.mjs on the real Oct 28 and Nov 18 files.
import { norm, normSeller, canonRun, canonInv, canonHist, FAMILY } from './canon.js';

export const ENGINE_VERSION = 'v2.4';
// Buyer codes come from each dealership's stock-number prefixes (for example A-, M-, C-)
let BUYERS = ['A', 'M', 'C'];
export const setBuyerCodes = (c) => { BUYERS = Array.isArray(c) ? c.map((x) => String(x).toUpperCase()).filter(Boolean) : ['A', 'M', 'C']; };
export const getBuyerCodes = () => BUYERS;
const buyerRe = () => (!BUYERS.length ? /(?!)/ : new RegExp('^(' + [...BUYERS].sort((a, b) => b.length - a.length).map((x) => x.replace(/[^A-Z0-9]/g, '')).join('|') + ')-'));
const TIERS = ['A', 'B', 'C', 'D'];
const drop = (t, k) => TIERS[Math.min(3, TIERS.indexOf(t) + k)];
const COND_RE = /engine noise|engine knock|transmission|trans issue|frame|structural|flood|no start|check engine|mechanical|salvage|airbag|branded title|rebuilt title/i;

// ---------- small numeric helpers (pandas semantics) ----------
const num = (v) => { if (v === null || v === undefined || v === '') return NaN; const n = Number(String(v).replace(/[,$\s]/g, '')); return Number.isFinite(n) ? n : NaN; };
export function quantile(arr, q) {
  const a = arr.filter((x) => Number.isFinite(x)).sort((x, y) => x - y);
  if (!a.length) return NaN;
  const pos = (a.length - 1) * q; const lo = Math.floor(pos); const hi = Math.ceil(pos);
  return a[lo] + (a[hi] - a[lo]) * (pos - lo);
}
export const median = (a) => quantile(a, 0.5);
// Python's round(): half to even
export function pyRound(x) {
  const f = Math.floor(x); const d = x - f;
  if (Math.abs(d - 0.5) < 1e-9) return f % 2 === 0 ? f : f + 1;
  return Math.round(x);
}
const r1 = (x) => Math.round(x * 10) / 10;
const dayMs = 86400000;
export const toDay = (s) => { if (!s) return NaN; const d = String(s).slice(0, 10); const [y, m, dd] = d.split('-').map(Number); return Date.UTC(y, m - 1, dd) / dayMs; };
const fromDay = (n) => new Date(n * dayMs).toISOString().slice(0, 10);

// ---------- header-tolerant field access ----------
function picker(row) {
  const keys = Object.keys(row); const low = {};
  for (const k of keys) low[k.replace(/^﻿/, '').trim().toLowerCase()] = k;
  return (...names) => { for (const n of names) { const k = low[n.toLowerCase()]; if (k !== undefined) return row[k]; } return undefined; };
}

// ---------- input preparation ----------
export function prepRun(rows) {
  return rows.filter((r) => Object.values(r).some((v) => v !== '' && v !== null && v !== undefined)).map((r) => {
    const g = picker(r);
    const make = norm(g('Make')); const model = norm(g('Model'));
    const [mk, base, variant] = canonRun(make, model);
    const sellerRaw = norm(g('Seller', 'Consignor', 'Dealership'));
    const gradeRaw = g('Condition Grade', 'Grade', 'CR');
    return {
      vin: norm(g('VIN', 'Vin')), year: num(g('Year')), make, model, miles: num(g('Mileage', 'Miles', 'Odometer')),
      color: norm(g('Color')), engine: norm(g('Engine')), trans: norm(g('Transmission')), drive: norm(g('Drive')),
      sellerRaw, seller: normSeller(sellerRaw), lane: num(g('Lane')), lot: num(g('Lot')),
      grade: num(gradeRaw), notes: String(g('Notes') ?? '').trim(), saved: norm(g('Saved')) === 'YES',
      mk, base, variant,
    };
  });
}

export function prepInventory(rows, dupPrefixes = ['AAA', 'MMM', 'CCC']) {
  const all = [];
  for (const r of rows) {
    const g = picker(r);
    const count = String(g('Count') ?? '').trim();
    if (count !== '' && !/^\d+$/.test(count)) continue; // Total / Average rows
    const year = num(g('Year'));
    if (!Number.isFinite(year)) continue;
    const make = norm(g('Make')); const model = norm(g('Model')); const trim = String(g('Trim') ?? '').trim();
    const [mk, base, variant] = canonInv(make, model, trim);
    const stock = String(g('Stock #', 'Stock', 'Stock Number') ?? '').trim();
    const vin = norm(g('Vin', 'VIN'));
    const vin6 = norm(g('Vin - Last 6', 'VIN Last 6', 'Last 6')) || (vin.length >= 6 ? vin.slice(-6) : '');
    const shadow = dupPrefixes.length > 0 && new RegExp('^(' + dupPrefixes.join('|') + ')').test(stock);
    const pd = String(g('Purchase Date') ?? '').trim();
    let pdate = '';
    const mm = pd.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (mm) pdate = `${mm[3]}-${mm[1].padStart(2, '0')}-${mm[2].padStart(2, '0')}`; else if (/^\d{4}-\d{2}-\d{2}/.test(pd)) pdate = pd.slice(0, 10);
    const m2 = stock.match(buyerRe());
    all.push({
      year, make, model, trim, color: String(g('Color') ?? '').trim(), miles: num(g('Mileage', 'Miles')), stock,
      vin: vin.length === 17 ? vin : null, vin6, age: num(g('Age')), cost: num(g('Purchase Price')), repairs: num(g('Repairs')),
      internet: num(g('Internet Price')), pdate, mk, base, variant, shadow,
      dupRule: shadow ? (/^(AAA|MMM)/.test(stock) ? 'AAA/MMM (dealer rule)' : 'CCC (extended rule)') : '',
      buyer: shadow ? '' : (m2 ? m2[1] : 'UNKNOWN'),
    });
  }
  for (const u of all) for (const k of ['cost', 'repairs', 'internet', 'age', 'miles']) if (!Number.isFinite(u[k])) u[k] = null;
  return { all, units: all.filter((u) => !u.shadow) };
}

// Run-list VINs teach which make each WMI (first 3 VIN characters) belongs to; used for unknown history model codes.
export function wmiMakes(runs) {
  const c = {};
  for (const run of runs) for (const r of run) {
    if (!r.vin || r.vin.length < 3 || !r.make) continue;
    const w = r.vin.slice(0, 3); (c[w] ||= {}); c[w][r.make] = (c[w][r.make] || 0) + 1;
  }
  const out = {};
  for (const [w, m] of Object.entries(c)) {
    const tot = Object.values(m).reduce((a, b) => a + b, 0);
    const [best, n] = Object.entries(m).sort((a, b) => b[1] - a[1])[0];
    if (n / tot >= 0.98) out[w] = best;
  }
  return out;
}

export function prepHistory(rows, runs = [], sourceLabel = '') {
  const wmi = wmiMakes(runs);
  const seen = new Set(); const out = []; const unmapped = new Set();
  for (const r of rows) {
    const g = picker(r);
    const vin = norm(g('Vin', 'VIN'));
    if (!vin || seen.has(vin)) continue;
    seen.add(vin);
    const code = norm(g('Model'));
    const [mk, base, variant, mapped] = canonHist(code, wmi[vin.slice(0, 3)]);
    if (!mapped) unmapped.add(code);
    const ll = String(g('Lane/Lot', 'Lane / Lot') ?? '').split('/');
    let date = String(g('Auction Date', 'Date', 'Sale Date') ?? '').trim();
    const mm = date.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
    if (mm) date = `${mm[3].length === 2 ? '20' + mm[3] : mm[3]}-${mm[1].padStart(2, '0')}-${mm[2].padStart(2, '0')}`;
    const sellerRaw = String(g('Dealership', 'Seller', 'Consignor') ?? '').trim();
    out.push({
      date: date.slice(0, 10), lane: (ll[0] || '').trim(), lot: (ll[1] || '').trim(), year: num(g('Year')), code, make: mk, base, variant,
      miles: num(g('Miles', 'Mileage')), vin, price: num(g('Sale Price', 'Price', 'Purchase Price')), seller: normSeller(sellerRaw),
      sellerRaw, buyer: 'UNKNOWN', buyerLink: '', source: sourceLabel,
    });
  }
  return { rows: out, unmapped: [...unmapped] };
}

export function mergeHistory(base, add) {
  const have = new Set(base.map((h) => h.vin));
  const fresh = add.filter((h) => !have.has(h.vin));
  return { merged: [...base, ...fresh], added: fresh, duplicates: add.length - fresh.length };
}

// Link purchases to the three buyers through a unique VIN match to a normal A-/M-/C- record (current snapshot, then older ones)
export function linkBuyers(hist, invUnits, olderSnapshots = []) {
  const match = (units, h) => {
    const hasVin = units.some((u) => u.vin);
    const c = hasVin ? units.filter((u) => u.vin === h.vin)
      : units.filter((u) => u.vin6 === h.vin.slice(-6) && u.year === h.year && Math.abs((u.miles ?? 1e9) - h.miles) < 5000);
    return c.length === 1 ? c[0] : null;
  };
  const inStock = new Set();
  for (const h of hist) {
    const c = match(invUnits, h);
    if (c) {
      inStock.add(c); h.inStock = true; h.stockAge = c.age;
      if (BUYERS.includes(c.buyer)) { h.buyer = c.buyer; h.buyerLink = c.vin ? 'Full VIN to current inventory' : 'VIN last 6 + year + mileage'; }
      continue;
    }
    h.inStock = false;
    if (h.buyer && h.buyer !== 'UNKNOWN') continue;
    for (const snap of olderSnapshots) {
      const c2 = match(snap, h);
      if (c2 && BUYERS.includes(c2.buyer)) { h.buyer = c2.buyer; h.buyerLink = 'VIN match to an earlier inventory snapshot'; break; }
    }
  }
  for (const u of invUnits) u.fromHistory = inStock.has(u);
  return hist;
}

// ---------- profiles ----------
function groupBy(arr, keyFn) { const m = new Map(); for (const x of arr) { const k = keyFn(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; }

export function buildProfiles(hist) {
  const prof = new Map();
  for (const [k, g] of groupBy(hist, (h) => h.make + '|' + h.base)) {
    const years = g.map((x) => x.year); const miles = g.map((x) => x.miles); const prices = g.map((x) => x.price).filter(Number.isFinite);
    const days = g.map((x) => toDay(x.date));
    prof.set(k, {
      key: k, mk: g[0].make, base: g[0].base, purchases: g.length, dates: new Set(g.map((x) => x.date)).size,
      yearMin: Math.min(...years), yearMax: Math.max(...years), yearMedian: median(years), years,
      milesMin: Math.min(...miles), milesMax: Math.max(...miles), milesMedian: median(miles),
      priceMin: prices.length ? Math.min(...prices) : null, priceMax: prices.length ? Math.max(...prices) : null, priceMedian: prices.length ? median(prices) : null,
      last: Math.max(...days), first: Math.min(...days), sellers: new Set(g.map((x) => x.seller)).size,
      variants: new Set(g.map((x) => x.variant)), codes: [...new Set(g.map((x) => x.code))].sort(),
    });
  }
  const sellers = new Map();
  for (const [s, g] of groupBy(hist, (h) => h.seller)) {
    const d = new Set(g.map((x) => x.date)).size;
    const models = {}; for (const x of g) models[x.base] = (models[x.base] || 0) + 1;
    const prices = g.map((x) => x.price).filter(Number.isFinite);
    sellers.set(s, {
      seller: s, raw: g[0].sellerRaw, purchases: g.length, dates: d, last: Math.max(...g.map((x) => toDay(x.date))), first: Math.min(...g.map((x) => toDay(x.date))),
      cls: d >= 3 ? 'PREFERRED' : 'FAMILIAR', models: Object.entries(models).sort((a, b) => b[1] - a[1]),
      yearMedian: median(g.map((x) => x.year)), milesMedian: median(g.map((x) => x.miles)), priceMedian: prices.length ? median(prices) : null,
      buyers: g.reduce((o, x) => { o[x.buyer] = (o[x.buyer] || 0) + 1; return o; }, {}),
    });
  }
  const sm = new Map();
  for (const [k, g] of groupBy(hist, (h) => h.seller + '|' + h.make + '|' + h.base)) sm.set(k, [g.length, new Set(g.map((x) => x.date)).size]);
  const ov = {
    milesMed: median(hist.map((h) => h.miles)), y10: quantile(hist.map((h) => h.year), 0.1), y90: quantile(hist.map((h) => h.year), 0.9),
    m10: quantile(hist.map((h) => h.miles), 0.1), m90: quantile(hist.map((h) => h.miles), 0.9),
  };
  return { prof, sellers, sm, ov };
}

export function inventoryStats(units) {
  const ages = units.map((u) => u.age).filter(Number.isFinite);
  const base = { total: units.length, median: median(ages), mean: ages.reduce((a, b) => a + b, 0) / (ages.length || 1), p25: quantile(ages, 0.25), p75: quantile(ages, 0.75), max: Math.max(...ages), min: Math.min(...ages) };
  const agingLine = 1.5 * base.median;
  const models = new Map();
  for (const [k, g] of groupBy(units, (u) => u.mk + '|' + u.base)) {
    const a = g.map((u) => u.age).filter(Number.isFinite);
    const m = { key: k, mk: g[0].mk, base: g[0].base, units: g.length, medianAge: median(a), oldest: Math.max(...a), newest: Math.min(...a), ages: [...a].sort((x, y) => y - x), years: g.map((u) => u.year).sort(), fromHistory: g.filter((u) => u.fromHistory).length };
    m.concern = (m.units >= 4 || (m.units >= 2 && m.medianAge > agingLine) || (m.units >= 2 && m.oldest > base.p75)) ? 'HIGH'
      : (m.units >= 2 || (m.units === 1 && m.oldest > base.median)) ? 'MODERATE' : 'LOW';
    models.set(k, m);
  }
  return { base, agingLine, models };
}

// ---------- scoring ----------
export function scoreWeek({ run, units, hist, auction, agingRule = 'median', agingDrop = 'v2.4' }) {
  const AUCTION = toDay(auction);
  const { prof, sellers, sm, ov } = buildProfiles(hist);
  const inv = inventoryStats(units);
  const { base: BS, agingLine: AGING_LINE, models: INV } = inv;
  const MED = BS.median; const P75 = BS.p75;

  const modelPts = (n, d) => (n === 0 ? 0 : Math.min(30, 9 * Math.log2(1 + d) + 1.5 * (n - d)));
  const yearPts = (y, p) => {
    if (p.years.includes(y)) return 15;
    if (p.yearMin <= y && y <= p.yearMax) return 12;
    const k = Math.min(Math.abs(y - p.yearMin), Math.abs(y - p.yearMax)); return Math.max(0, 12 - 3 * k);
  };
  const milesPts = (m, p) => {
    if (!Number.isFinite(m) || m < 1000 || m >= 900000) return 0;
    const w = p.purchases / (p.purchases + 2);
    const target = w * p.milesMedian + (1 - w) * ov.milesMed;
    const lo = Math.min(p.milesMin, target) * 0.9; const hi = Math.max(p.milesMax, target) * 1.1;
    if (lo <= m && m <= hi) return 15 - 4.5 * Math.min(1, Math.abs(Math.log(m / target)) / 0.5);
    const edge = m < lo ? lo : hi;
    return Math.max(0, 10.5 - 10.5 * Math.abs(Math.log(m / edge)) / 0.6);
  };
  const genericPts = (y, m) => {
    const yp = (ov.y10 <= y && y <= ov.y90) ? 7.5 : Math.max(0, 7.5 - 2.5 * Math.min(Math.abs(y - ov.y10), Math.abs(y - ov.y90)));
    let mp;
    if (!Number.isFinite(m) || m < 1000 || m >= 900000) mp = 0;
    else if (ov.m10 <= m && m <= ov.m90) mp = 7.5;
    else { const edge = m < ov.m10 ? ov.m10 : ov.m90; mp = Math.max(0, 7.5 - 7.5 * Math.abs(Math.log(m / edge)) / 0.6); }
    return [yp, mp];
  };
  const recencyPts = (last) => { const d = AUCTION - last; return d <= 14 ? 10 : d <= 35 ? 8 : d <= 63 ? 5 : 3; };
  const sellerPts = (seller, key) => {
    const s = sellers.get(seller);
    if (!s) return { depth: 0, rec: 0, same: 0, cls: 'UNFAMILIAR', n: 0, d: 0, last: null, smn: [0, 0] };
    const depth = Math.min(20, 8 + 4 * (s.dates - 1) + (s.purchases - s.dates));
    const days = AUCTION - s.last;
    const rec = days <= 21 ? 4 : days <= 42 ? 3 : days <= 70 ? 2 : 1;
    const smn = key ? (sm.get(seller + '|' + key) || [0, 0]) : [0, 0];
    const same = smn[0] === 0 ? 0 : smn[0] === 1 ? 4 : 6;
    return { depth, rec, same, cls: s.cls, n: s.purchases, d: s.dates, last: s.last, smn };
  };

  const out = run.map((row, idx) => {
    const key = row.mk + '|' + row.base;
    let p = prof.get(key); let famW = 1; let matchType = 'Exact model';
    if (!p && FAMILY[key]) { const [fk, w] = FAMILY[key]; p = prof.get(fk); famW = w; matchType = `Related model (${fk.split('|')[1]})`; }
    const sp = sellerPts(row.seller, matchType === 'Exact model' ? key : null);
    const sellerFit = Math.min(30, sp.depth + sp.rec + sp.same);
    const rec = { ...row, idx, sellerClass: sp.cls, sellerBuys: sp.n, sellerDates: sp.d, sellerLast: sp.last === null ? '' : fromDay(sp.last),
      sameSellerModelBuys: sp.smn[0], sameSellerModelDates: sp.smn[1], parts: { seller: r1(sellerFit), sellerDepth: sp.depth, sellerRecency: sp.rec, sellerSame: sp.same } };
    if (!p) {
      const [yp, mp] = genericPts(row.year, row.miles);
      Object.assign(rec, { histMatches: 0, histDates: 0, matchType: 'No history', fit: pyRound(sellerFit + yp + mp), genericBand: yp === 7.5 && mp === 7.5 });
      Object.assign(rec.parts, { model: 0, year: yp, miles: r1(mp), recency: 0 });
    } else {
      const n = p.purchases; const d = p.dates;
      const f = modelPts(n, d); const yp = yearPts(row.year, p); const mp = milesPts(row.miles, p); const rp = recencyPts(p.last);
      let veh = f + yp + mp + rp;
      if (row.variant && !p.variants.has(row.variant)) veh *= 0.85;
      veh *= famW;
      const cap = n === 1 ? 60 : n === 2 ? 75 : 100;
      Object.assign(rec, { histMatches: n, histDates: d, matchType, genericBand: false, fit: pyRound(Math.min(veh + sellerFit, cap)),
        histYears: p.yearMin !== p.yearMax ? `${p.yearMin}–${p.yearMax}` : `${p.yearMin}`, histMedianMiles: Math.round(p.milesMedian),
        histMedianPrice: p.priceMedian === null ? null : Math.round(p.priceMedian), histLast: fromDay(p.last) });
      Object.assign(rec.parts, { model: r1(f), year: yp, miles: r1(mp), recency: rp });
    }
    const iv = INV.get(key);
    if (!iv) Object.assign(rec, { sameModel: 0, compAges: '', compMedianAge: null, compOldest: null, pressure: 'LOW' });
    else Object.assign(rec, { sameModel: iv.units, compAges: iv.ages.join(', '), compMedianAge: iv.medianAge, compOldest: iv.oldest, pressure: iv.concern });
    let aging = false;
    if (rec.histMatches >= 2 && iv) {
      const hit = agingRule === 'v2.2' ? (iv.units >= 2 && (iv.medianAge > AGING_LINE || iv.oldest > P75)) : (iv.units >= 2 && iv.medianAge > AGING_LINE);
      if (hit || (iv.units === 1 && iv.oldest > P75)) aging = true;
    }
    rec.aging = aging;
    const flags = [];
    if (!Number.isFinite(row.grade)) flags.push('No grade'); else if (row.grade < 2.0) flags.push('LOW GRADE');
    if (COND_RE.test(row.notes || '')) flags.push('CONDITION REVIEW REQUIRED');
    if (row.miles < 1000 || row.miles >= 300000) flags.push('Mileage anomaly');
    rec.condition = flags.join('; ');
    const n = rec.histMatches; const d = rec.histDates;
    let conf = n === 0 ? 'LOW' : (n >= 4 && d >= 4 && rec.matchType === 'Exact model') ? 'HIGH' : (d >= 2 && rec.matchType === 'Exact model') ? 'MEDIUM' : 'LOW';
    if (sp.cls === 'UNFAMILIAR' && conf === 'HIGH') conf = 'MEDIUM';
    rec.confidence = conf;
    let tier;
    if (n === 0) {
      tier = (sp.cls === 'PREFERRED' && rec.genericBand) ? 'C' : 'D';
      rec.sellerDriven = tier === 'C'; rec.vehicleFloorFail = false;
    } else {
      rec.sellerDriven = false;
      const sellerOkA = sp.cls === 'PREFERRED' || (sp.cls === 'FAMILIAR' && sp.smn[0] >= 1);
      const vehOk = rec.parts.year >= 6 && mpRaw(rec) >= 6;
      rec.vehicleFloorFail = !vehOk;
      if (rec.fit >= 75 && (conf === 'HIGH' || conf === 'MEDIUM') && n >= 3 && sellerOkA && vehOk) tier = 'A';
      else if (rec.fit >= 62 && (conf === 'HIGH' || conf === 'MEDIUM') && vehOk) tier = 'B';
      else if (rec.fit >= 45) tier = 'C';
      else tier = 'D';
      if (tier === 'A' && rec.pressure === 'MODERATE') tier = 'B';
      rec.tierBeforeAging = tier;
      // v2.4 (approved by the dealer after the Nov 25 backtest): an aging warning drops one tier, not two, for a
      // deep-history model (3+ buys on 3+ dates) from a PREFERRED seller. agingDrop = 'v2.3' restores two tiers everywhere.
      const deep = n >= 3 && d >= 3 && sp.cls === 'PREFERRED';
      if (aging) tier = drop(tier, deep && agingDrop === 'v2.4' ? 1 : 2); else if (rec.pressure === 'HIGH') tier = drop(tier, 1);
    }
    if (/LOW GRADE|CONDITION REVIEW|Mileage anomaly/.test(rec.condition)) tier = drop(tier, 1);
    rec.tier = tier; rec.capped = false;
    return rec;
  });
  // keep the unrounded mileage points for the A/B floor exactly as Python does
  function mpRaw(rec) { return rec._mpRaw ?? rec.parts.miles; }

  // per-model caps (v1 rule, unchanged): A/B 2 per model (3 when pressure LOW), C 5 per model
  const CAP = { HIGH: 2, MODERATE: 2, LOW: 3 };
  const byFit = (a, b) => (b.fit - a.fit) || (a.miles - b.miles) || (a.idx - b.idx);
  const ab = out.filter((r) => r.tier === 'A' || r.tier === 'B').sort(byFit);
  for (const [, g] of groupBy(ab, (r) => r.mk + '|' + r.base)) {
    for (const r of g.slice(CAP[g[0].pressure])) { r.tier = drop(r.tier, 1); r.capped = true; }
  }
  const cc = out.filter((r) => r.tier === 'C' && r.histMatches > 0).sort(byFit);
  for (const [, g] of groupBy(cc, (r) => r.mk + '|' + r.base)) for (const r of g.slice(5)) { r.tier = 'D'; r.capped = true; }

  for (const r of out) { r.why = whyText(r); r.depri = depriText(r, MED, P75); }
  return { rows: out, prof, sellers, sm, ov, inv, auction };
}

function ageDesc(r) {
  if (!r.sameModel) return 'none in stock';
  const a = String(r.compAges).split(', ').map(Number);
  if (a.length === 1) return `${a[0]}d`;
  return `median ${median(a)}d, range ${Math.min(...a)}–${Math.max(...a)}d`;
}
function whyText(r) {
  const p = [];
  if (r.histMatches > 0) p.push(`${r.histMatches} ${r.base} buys/${r.histDates} dates`);
  if (r.sellerClass === 'UNFAMILIAR') p.push('unfamiliar seller (seller fit 0/30)');
  else p.push(`seller fit ${r.parts.seller}/30` + (r.sameSellerModelBuys ? `, seller sold dealer ${r.sameSellerModelBuys} ${r.base}` : ''));
  if (r.histMatches > 0 && r.parts.miles < 9) p.push(`miles off profile (hist med ${Math.floor(r.histMedianMiles / 1000)}k)`);
  if (r.histMatches > 0 && r.parts.year < 9) p.push(`year off profile (${r.histYears})`);
  p.push(r.sameModel ? `${r.sameModel} in stock (${ageDesc(r)})` : 'none in stock');
  if (r.variant) p.push(`${r.variant.toLowerCase()} variant`);
  return p.join('; ');
}
function depriText(r, MED, P75) {
  const rs = [];
  if (r.aging) rs.push(`AGING: comparables ${r.compAges}d (dealer median ${MED}d, p75 ${P75}d)`);
  else if (r.pressure === 'HIGH') rs.push(`Overstock: ${r.sameModel} in stock (${r.compAges}d)`);
  if (r.sellerClass === 'UNFAMILIAR') rs.push('Unfamiliar seller');
  if (r.histMatches === 1) rs.push('Weak sample: 1 purchase');
  if (r.histMatches > 0 && r.parts.miles < 6) rs.push(`Mileage mismatch vs hist median ${r.histMedianMiles?.toLocaleString()}`);
  if (r.histMatches > 0 && r.parts.year < 6) rs.push(`Year mismatch vs hist ${r.histYears}`);
  if (r.condition.includes('LOW GRADE')) rs.push(`Condition: grade ${r.grade}`);
  if (r.condition.includes('Mileage anomaly')) rs.push('Mileage anomaly in run list');
  if (r.capped) rs.push('Lower-ranked duplicate of a model already listed');
  if (r.histMatches === 0) rs.push('No Southern purchase history for this model');
  return rs.join('; ') || 'Lower overall fit score';
}

// Run sheet (v2.3): all A/B, selected C (fit >= 58, known seller, no low grade or mileage anomaly, best 2 per model), every Saved car
export function runSheet(rows) {
  const top = rows.filter((r) => r.tier === 'A' || r.tier === 'B');
  const watch = rows.filter((r) => r.tier === 'C' && !r.sellerDriven).sort((a, b) => (b.fit - a.fit) || (a.miles - b.miles));
  const selC = []; const per = {};
  for (const r of watch) {
    if (r.fit >= 58 && r.sellerClass !== 'UNFAMILIAR' && !/LOW GRADE|anomaly/.test(r.condition)) {
      const k = r.mk + '|' + r.base; per[k] = (per[k] || 0) + 1; if (per[k] <= 2) selC.push(r);
    }
  }
  const saved = rows.filter((r) => r.saved);
  const set = new Map();
  for (const r of [...top, ...selC, ...saved]) set.set(r.vin || r.idx, r);
  return [...set.values()].sort((a, b) => (a.lane - b.lane) || (a.lot - b.lot));
}

// Buyer Fit: tie-breaker only (engine.py buyer_fit)
export function buyerFit(rows, hist, units) {
  const B = BUYERS;
  const hl = hist.filter((h) => B.includes(h.buyer));
  const other = units.filter((u) => !u.fromHistory && B.includes(u.buyer));
  const cnt = (arr, f) => { const m = {}; for (const x of arr) { const k = f(x); m[k] = (m[k] || 0) + 1; } return m; };
  const sm = cnt(hl, (h) => [h.buyer, h.seller, h.make, h.base].join('|')); const m = cnt(hl, (h) => [h.buyer, h.make, h.base].join('|'));
  const s = cnt(hl, (h) => [h.buyer, h.seller].join('|')); const im = cnt(other, (u) => [u.buyer, u.mk, u.base].join('|'));
  for (const x of rows) {
    const ev = {};
    for (const b of B) {
      const e = { sm: sm[[b, x.seller, x.mk, x.base].join('|')] || 0, m: m[[b, x.mk, x.base].join('|')] || 0, s: s[[b, x.seller].join('|')] || 0, im: im[[b, x.mk, x.base].join('|')] || 0 };
      e.score = 4 * e.sm + 2 * e.m + 1.5 * e.s + 0.5 * e.im; ev[b] = e;
    }
    const tot = B.reduce((a, b) => a + ev[b].score, 0);
    if (!tot) { x.buyer = ''; x.buyerFit = 'UNKNOWN'; continue; }
    const b = B.reduce((a, c) => (ev[c].score > ev[a].score ? c : a), B[0]); const e = ev[b]; const share = e.score / tot;
    x.buyer = `Buyer ${b}`;
    x.buyerFit = ((e.sm >= 1 || (e.m >= 2 && e.s >= 1)) && share >= 0.6) ? 'HIGH' : ((e.m >= 2 || (e.m >= 1 && e.s >= 1) || e.s >= 2) && share >= 0.5) ? 'MEDIUM' : 'LOW';
  }
  return rows;
}

// Grade a week's list against the dealer's actual purchases (the post-auction file)
export function gradeWeek(week, purchases, offListScores = {}) {
  const byVin = new Map(week.rows.map((r) => [r.vin, r]));
  const listVins = new Set(week.dist.delivered.map((d) => d[5]).filter(Boolean));
  return purchases.map((p) => {
    const r = byVin.get(p.vin);
    const onList = listVins.size ? listVins.has(p.vin) : !!r;
    const off = offListScores[p.vin];
    return { ...p, onList, delivered: r ? { tier: r.tier, fit: r.fit, sellerClass: r.sellerClass, aging: r.aging, pressure: r.pressure, saved: r.saved, onRunSheet: r.onRunSheet, why: r.why } : (onList ? { tier: 'D', fit: null } : null),
      replay: off ? { ...off, scoredAfterwards: true } : null };
  });
}

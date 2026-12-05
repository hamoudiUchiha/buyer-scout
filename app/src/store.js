// Data loading and persistence.
//  - Demo dealership: demo.json, published with the page. It is built from the SYNTHETIC sample files
//    (scripts/make_demo.mjs); every name, VIN, stock number and price in it is made up.
//  - Dealerships added in the app: the viewer's private `db` space (data/users/<id>/) when the page runs as a
//    claude.ai Artifact, with this browser's storage as a fallback.
//  The private build used for the real partner dealership also read a live data file; that loader and its data are
//  not part of this public repository.
import { prepRun, prepInventory, prepHistory, scoreWeek, runSheet, buyerFit, linkBuyers, mergeHistory, ENGINE_VERSION } from './engine.js';
import { storage, slug, todayISO, daysBetween } from './util.js';


const T = ['A', 'B', 'C', 'D'];

let _claude = null;
export async function cap(name) {
  if (!window.claude?.use) return null;
  try { return await window.claude.use(name); } catch { return null; }
}

// ---------- demo bundle ----------
export async function loadDemo() {
  const r = await fetch('./demo.json');
  if (!r.ok) throw new Error('demo.json missing');
  return r.json();
}

// ---------- persistence (db, else this browser) ----------
let dbState = null;
async function getDb() {
  if (dbState) return dbState;
  const db = await cap('db'); const user = await cap('user');
  if (db && user) {
    try { const id = await user.id(); if (id) { dbState = { db, col: db.collection('data/users/' + id), where: 'account' }; return dbState; } } catch { /* fall through */ }
  }
  dbState = { db: null, where: 'browser' }; return dbState;
}
export async function storageWhere() { return (await getDb()).where; }
const CHUNK = 180000;
export async function saveBlob(key, obj) {
  const s = JSON.stringify(obj); const n = Math.ceil(s.length / CHUNK) || 1;
  const st = await getDb();
  if (st.db) {
    for (let i = 0; i < n; i++) await st.col.doc(`${key}__${i}`).set({ s: s.slice(i * CHUNK, (i + 1) * CHUNK) });
    await st.col.doc(`${key}__meta`).set({ n, ts: Date.now() });
  } else {
    storage(`bs:${key}`, obj);
  }
}
export async function loadBlob(key) {
  const st = await getDb();
  if (st.db) {
    try {
      const meta = await st.col.doc(`${key}__meta`).get();
      const m = meta?.data ? (typeof meta.data === 'function' ? meta.data() : meta.data) : meta;
      if (!m || !m.n) return null;
      let s = '';
      for (let i = 0; i < m.n; i++) { const d = await st.col.doc(`${key}__${i}`).get(); const v = d?.data ? (typeof d.data === 'function' ? d.data() : d.data) : d; s += v?.s || ''; }
      return JSON.parse(s);
    } catch { return null; }
  }
  return storage(`bs:${key}`);
}

// ---------- accounts ----------
export async function loadAccountIndex() { return (await loadBlob('accounts')) || { accounts: [] }; }
export async function saveAccountIndex(idx) { return saveBlob('accounts', idx); }

export function emptyBundle(meta) {
  return { schema: 1, generated: new Date().toISOString(), dealer: { ...meta, mode: 'local' }, history: [], snapshots: [], weeks: [], knowledge: { versions: [], proposals: [], findings: [], openQuestions: [] }, sellerNames: {} };
}

// Additions made in the app to the demo dealership (new weeks, purchases, decisions) live in an overlay on top of the demo data
export function applyOverlay(bundle, ov) {
  if (!ov) return bundle;
  const b = { ...bundle };
  b.history = [...bundle.history, ...(ov.history || []).filter((h) => !bundle.history.some((x) => x.vin === h.vin))];
  b.snapshots = [...bundle.snapshots, ...(ov.snapshots || []).filter((s) => !bundle.snapshots.some((x) => x.date === s.date))];
  const wk = new Map(bundle.weeks.map((w) => [w.auction, w]));
  for (const w of ov.weeks || []) wk.set(w.auction, w);
  b.weeks = [...wk.values()];
  b.decisions = { ...(bundle.decisions || {}), ...(ov.decisions || {}) };
  b.uploads = [...(bundle.uploads || []), ...(ov.uploads || [])];
  return b;
}

// ---------- the weekly cycle ----------
export function nextAuctionDate(bundle) {
  const last = [...bundle.weeks].map((w) => w.auction).sort().pop();
  const day = (bundle.dealer?.auctionDay || 'Wednesday');
  const target = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].indexOf(day);
  const d = new Date(); d.setUTCHours(0, 0, 0, 0);
  for (let i = 0; i < 8; i++) { const x = new Date(d.getTime() + i * 86400000); if (x.getUTCDay() === target) { const iso = x.toISOString().slice(0, 10); if (!last || iso > last) return iso; } }
  const x = new Date(d.getTime() + 7 * 86400000); return x.toISOString().slice(0, 10);
}

export function snapshotFromRows(rows, date, file, dupPrefixes) {
  const inv = prepInventory(rows, dupPrefixes);
  return { snapshot: { date, file, rows: inv.all.length, excluded: inv.all.length - inv.units.length, units: inv.units.map(stripUnit) }, inv };
}
const stripUnit = (u) => ({ year: u.year, make: u.make, model: u.model, trim: u.trim, color: u.color, miles: u.miles, stock: u.stock, vin: u.vin, vin6: u.vin6, age: u.age, cost: u.cost, repairs: u.repairs, internet: u.internet, pdate: u.pdate, buyer: u.buyer, mk: u.mk, base: u.base, variant: u.variant });

// Score a new auction week from an uploaded run list (and optionally a fresh inventory report)
export function buildWeek(bundle, { runRows, runFile, auction, snapshot }) {
  const run = prepRun(runRows);
  const snaps = [...bundle.snapshots].sort((a, b) => (a.date < b.date ? -1 : 1));
  const snap = snapshot || snaps[snaps.length - 1];
  if (!snap) throw new Error('Upload a current inventory report first.');
  const hist = bundle.history.filter((h) => h.date < auction).map((h) => ({ ...h }));
  const older = snaps.filter((s) => s !== snap).reverse().map((s) => s.units);
  const units = snap.units.map((u) => ({ ...u, shadow: false }));
  linkBuyers(hist, units, older);
  const res = scoreWeek({ run, units, hist, auction });
  buyerFit(res.rows, hist, units);
  const rs = new Set(runSheet(res.rows).map((r) => r.vin));
  const tiers = Object.fromEntries(T.map((t) => [t, res.rows.filter((r) => r.tier === t).length]));
  const keep = res.rows.filter((r) => r.tier !== 'D' || r.saved || rs.has(r.vin));
  const lanes = {}; for (const r of run) lanes[r.lane] = (lanes[r.lane] || 0) + 1;
  const weekNo = bundle.weeks.length ? Math.max(...bundle.weeks.map((w) => w.week || 0)) + Math.max(1, Math.round(daysBetween([...bundle.weeks].map((w) => w.auction).sort().pop(), auction) / 7)) : 1;
  const dq = [];
  const dupVins = run.length - new Set(run.map((r) => r.vin)).size; if (dupVins) dq.push(`${dupVins} duplicate VINs in the run list`);
  const noGrade = run.filter((r) => !Number.isFinite(r.grade)).length; if (noGrade) dq.push(`${noGrade} run-list cars have no condition grade`);
  const anomalies = run.filter((r) => r.miles < 1000 || r.miles >= 300000).length; if (anomalies) dq.push(`${anomalies} mileage anomalies (under 1,000 or 300,000+)`);
  if (snap.date && daysBetween(snap.date, auction) > 3) dq.push(`Inventory report is ${daysBetween(snap.date, auction)} days older than the auction`);
  const lastBuy = hist.length ? hist[hist.length - 1].date : null;
  if (lastBuy && daysBetween(lastBuy, auction) > 10) dq.push(`Last purchase file on record is from ${lastBuy}; recency is understated`);
  return {
    auction, week: weekNo, version: ENGINE_VERSION, inventoryDate: snap.date, runListRows: run.length, savedCount: run.filter((r) => r.saved).length,
    runSheetCount: rs.size, historyRows: hist.length, tiers, lanes, purchases: [], createdInApp: true, files: { runlist: runFile }, dq,
    rows: keep.map((r) => rowOut(r, rs)),
    dist: { delivered: res.rows.map((r) => [r.fit, T.indexOf(r.tier), 0, r.saved ? 1 : 0, rs.has(r.vin) ? 1 : 0, r.vin]) },
  };
}
const rowOut = (r, rs) => ({
  vin: r.vin, lane: r.lane, lot: r.lot, year: r.year, make: r.make, model: r.model, miles: r.miles, color: r.color, drive: r.drive, seller: r.sellerRaw,
  grade: Number.isFinite(r.grade) ? r.grade : null, tier: r.tier, fit: r.fit, sellerClass: r.sellerClass, sellerBuys: r.sellerBuys, sellerDates: r.sellerDates,
  sameSellerModel: r.sameSellerModelBuys ? `${r.sameSellerModelBuys} ${r.base} (${r.sameSellerModelDates} date${r.sameSellerModelDates > 1 ? 's' : ''})` : 'None',
  histMatches: r.histMatches ? `${r.histMatches} (${r.histDates} date${r.histDates !== 1 ? 's' : ''})` : '0', sameModel: r.sameModel, compAges: r.compAges,
  pressure: r.pressure, aging: r.aging, confidence: r.confidence, condition: r.condition, saved: r.saved, buyer: r.buyer, buyerFit: r.buyerFit,
  why: r.tier === 'D' ? r.depri : r.why, mk: r.mk, base: r.base, onRunSheet: rs.has(r.vin), bought: false, parts: { seller: r.parts.seller, model: r.parts.model, year: r.parts.year, miles: r.parts.miles, recency: r.parts.recency },
  histMedianPrice: r.histMedianPrice ?? null, histYears: r.histYears ?? null, histMedianMiles: r.histMedianMiles ?? null,
});

// After the sale: grade the week against the actual purchase file and fold the buys into history
export function closeWeek(bundle, week, purchaseRows, file) {
  const ph = prepHistory(purchaseRows, [], 'Post-auction purchase file');
  const buys = ph.rows.filter((p) => !week.auction || p.date === week.auction || !p.date);
  const others = ph.rows.filter((p) => p.date && p.date !== week.auction);
  const byVin = new Map(week.rows.map((r) => [r.vin, r]));
  const distByVin = new Map((week.dist?.delivered || []).filter((d) => d[5]).map((d) => [d[5], d]));
  const listVins = new Set((week.dist?.delivered || []).map((d) => d[5]).filter(Boolean));
  const fits = (week.dist?.delivered || []).map((d) => d[0]).filter(Number.isFinite);
  const pctRank = (f) => (f === null || f === undefined ? null : (fits.filter((x) => x > f).length + 0.5 * fits.filter((x) => x === f).length) / fits.length);
  // score off-list buys afterwards with the same context the week was scored with
  const snap = bundle.snapshots.find((s) => s.date === week.inventoryDate) || bundle.snapshots[bundle.snapshots.length - 1];
  const hist = bundle.history.filter((h) => h.date < week.auction);
  const off = buys.filter((p) => !listVins.has(p.vin));
  let offScores = {};
  if (off.length && snap) {
    const run = off.map((p) => ({ vin: p.vin, year: p.year, make: p.make, model: p.code, miles: p.miles, color: '', engine: '', trans: '', drive: '', sellerRaw: p.sellerRaw.toUpperCase(), seller: p.seller, lane: Number(p.lane) || 0, lot: Number(p.lot) || 0, grade: NaN, notes: '', saved: false, mk: p.make, base: p.base, variant: p.variant }));
    const res = scoreWeek({ run, units: snap.units, hist, auction: week.auction });
    for (const r of res.rows) offScores[r.vin] = { tier: r.tier, fit: r.fit, sellerClass: r.sellerClass, aging: r.aging, pressure: r.pressure, tierBeforeAging: r.tierBeforeAging ?? null, onRunSheet: false, sellerBuys: r.sellerBuys, sellerDates: r.sellerDates, histMatches: r.histMatches, sameModel: r.sameModel, compAges: r.compAges, scoredAfterwards: true, pctRank: null };
  }
  const purchases = buys.map((p) => {
    const r = byVin.get(p.vin); const d = distByVin.get(p.vin);
    const delivered = r ? { tier: r.tier, ranked: true, fit: r.fit, sellerClass: r.sellerClass, aging: r.aging, pressure: r.pressure, saved: r.saved, onRunSheet: r.onRunSheet, why: r.why, pctRank: pctRank(r.fit) }
      : d ? { tier: T[d[1]], ranked: true, fit: d[0], sellerClass: null, aging: false, pressure: null, saved: !!d[3], onRunSheet: !!d[4], why: 'Deprioritized (D)', pctRank: pctRank(d[0]) } : null;
    return { vin: p.vin, lane: Number(p.lane) || null, lot: Number(p.lot) || null, year: p.year, code: p.code, make: p.make, base: p.base, miles: p.miles, price: Number.isFinite(p.price) ? p.price : null, seller: p.seller, sellerRaw: p.sellerRaw, onList: listVins.has(p.vin), delivered, replay: offScores[p.vin] || (delivered ? { ...delivered, sellerBuys: null } : null) };
  });
  const dist = { ...week.dist, delivered: week.dist.delivered.map((d) => [d[0], d[1], buys.some((b) => b.vin === d[5]) ? 1 : 0, d[3], d[4], d[5]]) };
  const rows = week.rows.map((r) => ({ ...r, bought: buys.some((b) => b.vin === r.vin) }));
  const newHist = buys.concat(others).map((p) => ({ ...p, price: Number.isFinite(p.price) ? p.price : null, source: 'Post-auction purchase file' }));
  const merged = mergeHistory(bundle.history, newHist);
  return { week: { ...week, purchases, dist, rows, files: { ...(week.files || {}), purchases: file }, gradedAt: todayISO() }, historyAdded: merged.added, duplicates: merged.duplicates, unmapped: ph.unmapped };
}

// Onboarding: a new dealership from its inventory report and (optional) purchase history
export function onboard(meta, { invRows, invFile, histRows, histFile, runs = [] }) {
  const b = emptyBundle(meta);
  const { snapshot, inv } = snapshotFromRows(invRows, todayISO(), invFile, meta.dupPrefixes || []);
  b.snapshots = [snapshot];
  let unmapped = [];
  if (histRows?.length) {
    const ph = prepHistory(histRows, runs, 'Starting purchase history');
    unmapped = ph.unmapped;
    const hist = ph.rows.map((h) => ({ ...h, price: Number.isFinite(h.price) ? h.price : null }));
    linkBuyers(hist, inv.units, []);
    b.history = hist.sort((x, y) => (x.date < y.date ? -1 : 1));
  }
  b.uploads = [{ at: new Date().toISOString(), kind: 'inventory', file: invFile, rows: invRows.length }, ...(histRows?.length ? [{ at: new Date().toISOString(), kind: 'purchases', file: histFile, rows: histRows.length }] : [])];
  b.dealer.id = meta.id || slug(meta.name) + '-' + Math.random().toString(36).slice(2, 6);
  return { bundle: b, unmapped, excluded: inv.all.length - inv.units.length };
}

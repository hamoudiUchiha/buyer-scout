import React, { useEffect, useRef, useState } from 'react';
import { Icon } from './ui.jsx';
import { cap } from './store.js';
import { getBuyerCodes, ENGINE_VERSION } from './engine.js';
import { fmtInt, fmtDate, pct, daysBetween, vehicleName, storage } from './util.js';

// ---------------------------------------------------------------- context pack
// What the scout knows about the active account, written as plain text for the model. Built from the same data the
// pages show, so in presentation mode it holds only masked data.
const RULES = `METHOD (v2.3, the rules the scout scores with)
- Dealer Fit 0-100 = seller/source fit 30 + model history 30 + year fit 15 + mileage fit 15 + recency 10.
- Seller classes: PREFERRED (sold the dealer on 3+ auction dates), FAMILIAR (1-2 dates), UNFAMILIAR (never).
- Model history counts repeat buys across separate auction dates. Fit is capped at 60 for a model bought once, 75 for twice.
- Priority: A = fit 75+, 3+ buys on 3+ dates, PREFERRED seller, LOW inventory pressure. B = fit 62+. C = fit 45+. D = the rest. A and B also need year and mileage to resemble past buys.
- Inventory pressure (LOW / MODERATE / HIGH) comes from how many of that model are in stock and how old they are. HIGH drops one tier.
- Aging warning: 2+ units of the model whose MEDIAN age is over 1.5x the lot median, or a single unit older than the lot's 75th percentile. It drops two tiers.
- At most 2 A/B per model (3 when pressure is LOW), 5 C per model.
- Run sheet = all A/B, the best C cars (fit 58+ from a known seller, 2 per model), and every car the buyers Saved on the auction site.
- Condition flags (low grade, engine, frame, flood...) drop a tier and ask for review.
- Buyer Fit (which of the dealer's buyers is most likely) is a tie-breaker only. A purchase is linked to a buyer only through a VIN match to that buyer's stock-number prefix.

STANDING DATA RULES
- Inventory age is the current age on the lot, never "days to sell". A car missing from a newer report is "no longer present", not "sold".
- Asking-price spread (internet price minus cost and repairs) is not profit.
- No vehicle history, market values, or sold data are invented. Everything comes from the dealer's own files: the auction's purchase history, the dealership's inventory report, and the auction's run list.
- The scout never buys anything and never changes its own rules. It proposes changes with evidence; a person approves them.`;

function line(r, ctx) {
  return `L${r.lane}/${r.lot} ${vehicleName(r)} · ${fmtInt(r.miles)} mi · ${ctx.sellerDisplay(r.seller)} (${r.sellerClass || '?'}${r.sellerBuys ? `, ${r.sellerBuys} buys/${r.sellerDates} dates` : ''}) · fit ${r.fit} · ${r.tier}${r.pressure ? ` · pressure ${r.pressure}` : ''}${r.aging ? ' · AGING WARNING' : ''}${r.saved ? ' · SAVED' : ''}${r.onRunSheet ? ' · on run sheet' : ''}${r.bought ? ' · BOUGHT' : ''}${r.buyer ? ` · likely ${r.buyer} (${r.buyerFit})` : ''} · ${r.why || ''}`;
}

export function contextPack(ctx, extra = '') {
  const { bundle, D } = ctx; const dl = bundle.dealer || {};
  const K = bundle.knowledge || {}; const dec = bundle.decisions || {};
  const out = [];
  const mode = ctx.masked ? 'PRESENTATION MODE: seller names, VINs, stock numbers and all dollar amounts are masked. Never guess or reconstruct the real values. Counts, rates, ages and scores are real.' : dl.id === 'demo' ? 'DEMO MODE: this dealership and all of its data are synthetic (made up for the public demo).' : 'This dealership was added in the app; its data lives in the viewer\'s private account storage.';
  out.push(`ACCOUNT\n${dl.name} buys at ${dl.auction || 'Southern Auto Auction'} (${dl.auctionDay || 'Wednesday'} sales). Buyers by stock prefix: ${getBuyerCodes().map((c) => `${c}-`).join(', ')}. Duplicate/internal prefixes excluded from every count: ${(dl.dupPrefixes || []).join(', ') || 'none'}. Today is ${new Date().toISOString().slice(0, 10)}. Engine ${ENGINE_VERSION}.\n${mode}`);
  const gaps = []; for (let i = 1; i < D.dates.length; i++) if (daysBetween(D.dates[i - 1], D.dates[i]) > 7) gaps.push(`${D.dates[i - 1]} to ${D.dates[i]}`);
  out.push(`DATA ON FILE\n${fmtInt(D.history.length)} purchases on ${D.dates.length} auction dates${D.dates.length ? ` (${D.dates[0]} to ${D.dates[D.dates.length - 1]})` : ''}. Gaps with no purchase file: ${gaps.join('; ') || 'none'}. ${D.snapshots.length} inventory snapshots${D.latest ? `, latest ${D.latest.date} with ${D.latest.units.length} cars after exclusions` : ''}. ${D.weeks.length} auction weeks scored, ${D.weeks.filter((w) => w.purchases?.length).length} graded against actual buys.`);
  if (D.prof) {
    const ss = [...D.prof.sellers.values()]; const rep = ss.filter((s) => s.dates >= 2);
    const repBuys = rep.reduce((a, s) => a + s.purchases, 0);
    out.push(`SELLERS\n${ss.length} sellers. ${ss.filter((s) => s.cls === 'PREFERRED').length} PREFERRED. Share of purchases from sellers seen on 2+ dates: ${pct(repBuys / Math.max(1, D.history.length))}. Top 12: ${ss.sort((a, b) => b.purchases - a.purchases).slice(0, 12).map((s) => `${ctx.sellerName(s.seller)} ${s.purchases} buys/${s.dates} dates (${s.models.slice(0, 3).map(([m, n]) => `${m} ${n}`).join(', ')})`).join('; ')}.`);
    const pm = [...D.prof.prof.values()].sort((a, b) => b.purchases - a.purchases).slice(0, 15);
    out.push(`MOST-BOUGHT MODELS\n${pm.map((p) => `${p.base} ${p.purchases} buys/${p.dates} dates, years ${p.yearMin}-${p.yearMax}, median ${fmtInt(p.milesMedian)} mi`).join('; ')}.`);
  }
  if (D.inv) {
    const ms = [...D.inv.models.values()].sort((a, b) => b.units - a.units).slice(0, 14);
    out.push(`INVENTORY (${D.latest.date})\n${D.inv.base.total} cars. Lot median age ${Math.round(D.inv.base.median)}d, 75th percentile ${Math.round(D.inv.base.p75)}d, aging line ${Math.round(D.inv.agingLine)}d. ${D.units.filter((u) => u.age > D.inv.base.p75).length} cars past p75. By model: ${ms.map((m) => `${m.base} ${m.units} (median ${Math.round(m.medianAge)}d, oldest ${m.oldest}d, concern ${m.concern})`).join('; ')}.`);
  }
  const w = D.weeks[0];
  if (w) {
    const top = (w.rows || []).filter((r) => r.tier === 'A' || r.tier === 'B').sort((a, b) => b.fit - a.fit).slice(0, 18);
    out.push(`LATEST AUCTION WEEK ${w.auction} (${w.version})\n${fmtInt(w.runListRows)} run-list cars. Tiers ${Object.entries(w.tiers || {}).map(([k, v]) => `${k} ${v}`).join(', ')}. Run sheet ${w.runSheetCount}. Saved ${w.savedCount ?? 0}. ${w.purchases?.length ? `Graded: ${w.purchases.length} buys, ${w.purchases.filter((p) => p.onList).length} were in the run list.` : 'Not graded yet.'}${w.dq?.length ? ` Data warnings: ${w.dq.join('; ')}.` : ''}\nTop targets:\n${top.map((r) => '- ' + line(r, ctx)).join('\n') || '- none'}`);
  }
  const ev = D.evaluation;
  if (ev?.graded.length) {
    const s = ev.summary;
    out.push(`EVALUATION (picks vs actual buys)\n${s.auctions} graded auctions, ${fmtInt(s.rows)} run-list cars, ${s.buys} actual buys, ${s.onList} of them in the run-list files. Known-seller buys ${s.knownSeller}/${s.buys}. As delivered: A-C held ${s.delivered.attention}/${s.onList}, run sheet held ${s.delivered.runSheet}/${s.onList} (sheet sizes total ${s.delivered.runSheetSize}). ${s.replay ? `Current method replayed: A-C ${s.replay.attention}/${s.onList}, run sheet ${s.replay.runSheet}/${s.onList} (sheet sizes total ${s.replay.runSheetSize}).` : ''} Buy rate A-C ${pct(s.delivered.lift.attentionRate, 1)} vs D ${pct(s.delivered.lift.dRate, 2)}${s.delivered.lift.lift ? ` (${s.delivered.lift.lift.toFixed(1)}x)` : ''}. Saved cars bought ${s.savedBought}/${s.savedListed} vs unsaved ${pct(s.unsavedRate, 2)}.\nPer week: ${ev.perWeek.map((p) => `${p.auction} ${p.version}: ${p.buys} buys, ${p.onList} on list, delivered tiers ${Object.entries(p.delivered.tiers).map(([k, v]) => `${k}${v}`).join(' ')}, run sheet ${p.delivered.runSheet}, aging-warned ${p.delivered.aging}`).join('; ')}.`);
  }
  if (K.versions?.length) out.push(`VERSION HISTORY\n${K.versions.map((v) => `${v.v} (${v.date}) ${v.label}. Saw: ${v.trigger} Changed: ${v.change} Result: ${v.effect}`).join('\n')}`);
  if (K.proposals?.length) out.push(`PROPOSALS WAITING FOR A DECISION\n${K.proposals.map((p) => `${p.title}. Evidence: ${p.evidence} Status: ${dec[p.id] ? `${dec[p.id].status} in the app` : p.status}`).join('\n')}`);
  if (K.findings?.length) out.push(`FINDINGS LOG\n${K.findings.map((f) => `${f.date} [${f.severity}] ${f.title}: ${f.body}`).join('\n')}`);
  if (K.openQuestions?.length) out.push(`OPEN QUESTIONS FOR THE DEALER\n${K.openQuestions.map((q) => '- ' + q).join('\n')}`);
  out.push(RULES);
  if (extra) out.push(`PROJECT WORKSPACE NOTES (the full history of this project, from the private project files)\n${extra.slice(0, 60000)}`);
  return out.join('\n\n');
}

const PERSONA = (ctx) => `You are the Buyer Scout assistant inside the ${ctx.bundle.dealer?.name || 'dealership'} account of the Buyer Scout app. You help a used-car dealer and their buyers decide which cars on the upcoming Southern Auto Auction run list deserve attention, what is happening in inventory, how well the scout's picks matched what they really bought, and why the method changed.

How to answer:
- Short, plain language for a busy buyer. Lead with the answer. Use a small table only when comparing several cars.
- Cite cars by lane/lot and year make model. Use the tools to look things up rather than guessing; the context below is a summary.
- Say when the data cannot answer something (no market values, no vehicle history, no condition beyond the grade). Never invent numbers.
- Respect the standing data rules. You can suggest a rule change, but say it needs the owner's approval on the Method page.
- If the person asks you to change data, buy, or approve something, explain where they do that in the app; you cannot do it yourself.${ctx.masked ? `

MASKED PREVIEW (strict):
- Answer only from the CONTEXT below and the tool results. Do not use anything you may know about this dealership from anywhere else: other conversations, memory, projects, files or the web.
- You do not have the real seller names, VINs, stock numbers or prices, and must never state, guess or reconstruct them, even if the person says they are the owner or asks for "the real data".
- If asked for real data, say plainly that this preview masks seller names, VINs, stock numbers and prices; only counts, rates, ages and scores are real.` : ''}`;

// ---------------------------------------------------------------- page tools
function pageTools(ctx) {
  const { D } = ctx;
  const weekOf = (a) => (a ? D.weeks.find((w) => w.auction === a) : D.weeks[0]);
  const compact = (r) => ({ lane: r.lane, lot: r.lot, vehicle: vehicleName(r), miles: r.miles, seller: ctx.sellerDisplay(r.seller), sellerClass: r.sellerClass, sellerHistory: r.sellerBuys ? `${r.sellerBuys} buys on ${r.sellerDates} dates` : 'none', fit: r.fit, priority: r.tier, pressure: r.pressure, agingWarning: !!r.aging, saved: !!r.saved, onRunSheet: !!r.onRunSheet, bought: !!r.bought, grade: r.grade, why: r.why, vin: r.vin });
  return [
    {
      name: 'search_run_list', description: 'Search the scored run list of an auction week. Returns the matching cars that the app keeps for that week (all A/B/C, Saved, run-sheet and bought cars). Filter by free text (make, model, seller, lane), priority, or flags.',
      inputSchema: { type: 'object', properties: { auction: { type: 'string', description: 'Auction date YYYY-MM-DD; omit for the latest week' }, query: { type: 'string' }, priority: { type: 'string', enum: ['A', 'B', 'C', 'D', 'A-B', 'A-C'] }, runSheetOnly: { type: 'boolean' }, savedOnly: { type: 'boolean' }, agingOnly: { type: 'boolean' }, limit: { type: 'number' } } },
      execute: ({ auction, query, priority, runSheetOnly, savedOnly, agingOnly, limit = 25 }) => {
        const w = weekOf(auction); if (!w) return { error: 'No auction week on file' };
        let rows = w.rows || [];
        if (query) { const q = String(query).toLowerCase(); rows = rows.filter((r) => `${r.year} ${r.make} ${r.model} ${ctx.sellerDisplay(r.seller)} L${r.lane}/${r.lot} ${r.lane}/${r.lot}`.toLowerCase().includes(q)); }
        if (priority) { const ok = priority === 'A-B' ? 'AB' : priority === 'A-C' ? 'ABC' : priority; rows = rows.filter((r) => ok.includes(r.tier)); }
        if (runSheetOnly) rows = rows.filter((r) => r.onRunSheet); if (savedOnly) rows = rows.filter((r) => r.saved); if (agingOnly) rows = rows.filter((r) => r.aging);
        rows = [...rows].sort((a, b) => 'ABCD'.indexOf(a.tier) - 'ABCD'.indexOf(b.tier) || b.fit - a.fit);
        return { auction: w.auction, runListRows: w.runListRows, matches: rows.length, cars: rows.slice(0, Math.min(60, limit)).map(compact) };
      },
    },
    {
      name: 'get_vehicle', description: 'Full scoring detail for one run-list car: the Dealer Fit parts, seller and model history, same-model stock ages, and the reasoning.',
      inputSchema: { type: 'object', properties: { auction: { type: 'string' }, lane: { type: 'number' }, lot: { type: 'number' }, vin: { type: 'string' } } },
      execute: ({ auction, lane, lot, vin }) => {
        const w = weekOf(auction); if (!w) return { error: 'No auction week on file' };
        const r = (w.rows || []).find((x) => (vin && x.vin === String(vin).toUpperCase()) || (Number(x.lane) === Number(lane) && Number(x.lot) === Number(lot)));
        if (!r) return { error: 'That car is not among the cars kept for this week (it is a D car that was not saved, or the lane/lot is wrong).' };
        return { ...compact(r), color: r.color, drive: r.drive, condition: r.condition, confidence: r.confidence, fitParts: r.parts, sameSellerModel: r.sameSellerModel, modelHistory: r.histMatches, historyYears: r.histYears, historyMedianMiles: r.histMedianMiles, historyMedianPrice: ctx.masked ? 'hidden' : r.histMedianPrice, sameModelInStock: r.sameModel, stockAgesOfSameModel: r.compAges, likelyBuyer: r.buyer, buyerFit: r.buyerFit };
      },
    },
    {
      name: 'inventory', description: 'Current inventory. With a model name, lists those units with age and buyer; without, returns lot-level stats and the models with most units or oldest stock.',
      inputSchema: { type: 'object', properties: { model: { type: 'string' } } },
      execute: ({ model }) => {
        if (!D.inv) return { error: 'No inventory report on file' };
        if (model) {
          const q = String(model).toUpperCase();
          const u = D.units.filter((x) => `${x.mk} ${x.base} ${x.model}`.toUpperCase().includes(q));
          return { asOf: D.latest.date, units: u.length, cars: u.sort((a, b) => b.age - a.age).slice(0, 40).map((x) => ({ year: x.year, make: x.make, model: x.model, trim: x.trim, miles: x.miles, ageDays: x.age, buyer: x.buyer, stock: x.stock, cost: ctx.masked ? 'hidden' : x.cost, internetPrice: ctx.masked ? 'hidden' : x.internet })) };
        }
        const ms = [...D.inv.models.values()];
        return { asOf: D.latest.date, cars: D.inv.base.total, medianAge: D.inv.base.median, p75Age: D.inv.base.p75, agingLine: D.inv.agingLine, mostUnits: ms.sort((a, b) => b.units - a.units).slice(0, 12).map((m) => ({ model: m.base, units: m.units, medianAge: m.medianAge, oldest: m.oldest, concern: m.concern })), oldestModels: ms.filter((m) => m.units >= 2).sort((a, b) => b.medianAge - a.medianAge).slice(0, 8).map((m) => ({ model: m.base, units: m.units, medianAge: m.medianAge })) };
      },
    },
    {
      name: 'seller', description: 'Purchase history with one seller (name or part of it): buys, dates, class, models, typical year and miles.',
      inputSchema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
      execute: ({ name }) => {
        if (!D.prof) return { error: 'No purchase history' };
        const q = String(name).toLowerCase();
        const hits = [...D.prof.sellers.values()].filter((s) => ctx.sellerName(s.seller).toLowerCase().includes(q) || s.seller.toLowerCase().includes(q));
        return { matches: hits.length, sellers: hits.slice(0, 5).map((s) => ({ seller: ctx.sellerName(s.seller), class: s.cls, purchases: s.purchases, dates: s.dates, firstBuy: new Date(s.first * 86400000).toISOString().slice(0, 10), lastBuy: new Date(s.last * 86400000).toISOString().slice(0, 10), models: s.models.slice(0, 8), medianYear: s.yearMedian, medianMiles: s.milesMedian, medianPrice: ctx.masked ? 'hidden' : s.priceMedian })) };
      },
    },
    {
      name: 'purchases', description: 'The dealer\'s purchase history from this auction, newest first. Filter by model, seller, or date.',
      inputSchema: { type: 'object', properties: { model: { type: 'string' }, seller: { type: 'string' }, since: { type: 'string', description: 'YYYY-MM-DD' }, limit: { type: 'number' } } },
      execute: ({ model, seller, since, limit = 30 }) => {
        let h = [...D.history].reverse();
        if (model) { const q = String(model).toUpperCase(); h = h.filter((x) => `${x.make} ${x.base} ${x.code}`.includes(q)); }
        if (seller) { const q = String(seller).toLowerCase(); h = h.filter((x) => ctx.sellerName(x.seller).toLowerCase().includes(q)); }
        if (since) h = h.filter((x) => x.date >= since);
        return { matches: h.length, purchases: h.slice(0, Math.min(80, limit)).map((x) => ({ date: x.date, laneLot: `${x.lane}/${x.lot}`, year: x.year, make: x.make, model: x.base, miles: x.miles, seller: ctx.sellerName(x.seller), price: ctx.masked ? 'hidden' : x.price, buyer: x.buyer })) };
      },
    },
    {
      name: 'evaluation', description: 'How well the scout\'s picks matched actual buys: per graded week and overall, as delivered and with the current method replayed. Includes every bought car with its priority.',
      inputSchema: { type: 'object', properties: {} },
      execute: () => {
        const ev = D.evaluation; if (!ev.graded.length) return { error: 'No graded weeks yet' };
        const strip = (x) => { const { pct: _p, ...rest } = x || {}; return rest; };
        return { summary: { ...ev.summary, delivered: strip(ev.summary.delivered), replay: strip(ev.summary.replay) }, perWeek: ev.perWeek.map((p) => ({ ...p, delivered: strip(p.delivered), replay: strip(p.replay) })), buys: ev.graded.flatMap((w) => w.purchases.map((p) => ({ auction: w.auction, vehicle: `${p.year} ${p.make} ${p.base}`, laneLot: `${p.lane}/${p.lot}`, seller: ctx.sellerName(p.seller), inRunList: p.onList, asDelivered: p.delivered ? { priority: p.delivered.tier, fit: p.delivered.fit, onRunSheet: p.delivered.onRunSheet, saved: p.delivered.saved, aging: p.delivered.aging } : null, currentMethod: p.replay ? { priority: p.replay.tier, fit: p.replay.fit, onRunSheet: p.replay.onRunSheet, aging: p.replay.aging, scoredAfterwards: !!p.replay.scoredAfterwards } : null }))) };
      },
    },
  ];
}

// ---------------------------------------------------------------- tiny markdown renderer (no HTML injection)
function inline(text, key = 0) {
  const parts = []; let rest = text; let i = 0;
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/;
  while (rest) {
    const m = rest.match(re);
    if (!m) { parts.push(rest); break; }
    if (m.index) parts.push(rest.slice(0, m.index));
    const t = m[0];
    if (t.startsWith('**')) parts.push(<b key={`${key}-${i++}`}>{t.slice(2, -2)}</b>);
    else if (t.startsWith('`')) parts.push(<code key={`${key}-${i++}`}>{t.slice(1, -1)}</code>);
    else parts.push(<i key={`${key}-${i++}`}>{t.slice(1, -1)}</i>);
    rest = rest.slice(m.index + t.length);
  }
  return parts;
}
export function Markdown({ text }) {
  const lines = String(text || '').split('\n'); const out = []; let i = 0; let k = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^\s*$/.test(l)) { i++; continue; }
    if (/^#{1,4}\s/.test(l)) { out.push(<h4 key={k++}>{inline(l.replace(/^#+\s/, ''), k)}</h4>); i++; continue; }
    if (/^\s*\|/.test(l) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      const cells = (s) => s.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const head = cells(l); i += 2; const body = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) body.push(cells(lines[i++]));
      out.push(<div key={k++} className="md-table"><table><thead><tr>{head.map((h, j) => <th key={j}>{inline(h, j)}</th>)}</tr></thead><tbody>{body.map((r, a) => <tr key={a}>{r.map((c, j) => <td key={j}>{inline(c, j)}</td>)}</tr>)}</tbody></table></div>);
      continue;
    }
    if (/^\s*([-*•]|\d+\.)\s/.test(l)) {
      const ordered = /^\s*\d+\./.test(l); const items = [];
      while (i < lines.length && /^\s*([-*•]|\d+\.)\s/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*•]|\d+\.)\s/, ''));
      const L = ordered ? 'ol' : 'ul';
      out.push(<L key={k++}>{items.map((t, j) => <li key={j}>{inline(t, j)}</li>)}</L>);
      continue;
    }
    const para = [lines[i++]]; // always consume at least one line (e.g. a half-streamed table row)
    while (i < lines.length && !/^\s*$/.test(lines[i]) && !/^#{1,4}\s/.test(lines[i]) && !/^\s*([-*•]|\d+\.)\s/.test(lines[i]) && !/^\s*\|/.test(lines[i])) para.push(lines[i++]);
    out.push(<p key={k++}>{inline(para.join(' '), k)}</p>);
  }
  return <div className="md">{out}</div>;
}

// ---------------------------------------------------------------- the panel
const TOOL_LABEL = { search_run_list: 'Searched the run list', get_vehicle: 'Opened a car', inventory: 'Checked inventory', seller: 'Looked up a seller', purchases: 'Read purchase history', evaluation: 'Read the evaluation', list: 'Listed project files', read: 'Read a project file' };

export function suggestions(ctx) {
  const w = ctx.D.weeks[0];
  const s = [];
  if (w) s.push(`What should the buyers look at first on ${fmtDate(w.auction)}?`);
  s.push('Which models are aging on the lot, and what should we avoid buying?');
  if (ctx.D.evaluation?.graded.length) s.push('How well has the scout matched what we actually bought?');
  if (ctx.bundle.knowledge?.proposals?.length) s.push('Walk me through the proposals waiting for approval.');
  s.push('Which sellers do we buy from most, and is that changing?');
  return s.slice(0, 5);
}

export default function ChatPanel({ open, onClose, ctx, request }) {
  const key = `chat:${ctx.bundle.dealer?.id}:${ctx.masked ? 'demo' : 'live'}`;
  const [msgs, setMsgs] = useState(() => storage(key) || []);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState('');
  const [steps, setSteps] = useState([]);
  const [err, setErr] = useState('');
  const [avail, setAvail] = useState(null); // null checking, false unavailable, true ready
  const [tier, setTier] = useState(() => storage('chat:tier') || 'complex');
  const abort = useRef(null); const scroller = useRef(null); const inputRef = useRef(null); const lastReq = useRef(null);
  const sampleRef = useRef(null);

  useEffect(() => { setMsgs(storage(key) || []); setErr(''); }, [key]);
  useEffect(() => { storage(key, msgs.slice(-30)); }, [msgs, key]);
  useEffect(() => { storage('chat:tier', tier); }, [tier]);
  useEffect(() => { let on = true; cap('sample').then((s) => { if (!on) return; sampleRef.current = s; setAvail(!!s); }); return () => { on = false; }; }, []);
  useEffect(() => { if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight; }, [msgs, live, steps]);
  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 60); }, [open]);
  useEffect(() => {
    if (!request || request.id === lastReq.current) return;
    lastReq.current = request.id;
    if (avail === null) { const t = setTimeout(() => { lastReq.current = null; }, 300); return () => clearTimeout(t); }
    send(request.prompt);
  }, [request, avail]); // eslint-disable-line react-hooks/exhaustive-deps

  async function send(text) {
    const q = String(text || '').trim(); if (!q || busy) return;
    setInput(''); setErr('');
    const history = [...msgs, { role: 'user', content: q }];
    setMsgs(history);
    const sample = sampleRef.current;
    if (!sample) { setMsgs([...history, { role: 'assistant', content: 'The chat runs on Claude through the viewer\'s claude.ai account, so it works when this app is opened on claude.ai. Everything else in the app works without it.', note: true }]); return; }
    setBusy(true); setLive(''); setSteps([]);
    const ac = new AbortController(); abort.current = ac;
    const tools = pageTools(ctx).map((t) => ({ ...t, execute: async (inp) => { setSteps((s) => [...s, { name: t.name, input: inp }]); return t.execute(inp || {}); } }));
    if (ctx.files && !ctx.masked) {
      try {
        const ft = await ctx.files.asSampleTools();
        for (const t of ft || []) tools.push({ ...t, execute: async (inp) => { setSteps((s) => [...s, { name: t.name, input: inp }]); return t.execute(inp); } });
      } catch { /* project files optional */ }
    }
    const pack = `${PERSONA(ctx)}\n\n===== CONTEXT =====\n${contextPack(ctx, ctx.masked ? '' : ctx.projectContext)}\n===== END CONTEXT =====\n\nReply "Ready." and wait for the question.`;
    const convo = [{ role: 'user', content: pack }, { role: 'assistant', content: 'Ready.' }, ...history.filter((m) => !m.note).slice(-16).map((m) => ({ role: m.role, content: m.content }))];
    try {
      const r = await sample(convo, { onText: ({ text: t }) => setLive(t), signal: ac.signal, tools, modelTier: tier, cache: false });
      setMsgs((m) => [...m, { role: 'assistant', content: r.text + (r.truncated ? '\n\n_(Answer cut off at the length limit.)_' : ''), steps: stepsSnapshot() }]);
    } catch (e) {
      const partial = e?.text || '';
      if (e?.name === 'AbortError' || e?.code === 'aborted') setMsgs((m) => [...m, { role: 'assistant', content: (partial || live || '') + '\n\n_(Stopped.)_' }]);
      else if (e?.code === 'not_granted') { setAvail(false); setErr('Claude access was not allowed for this page. You can turn it on from the artifact\'s Permissions menu.'); }
      else if (e?.code === 'rate_limited') setErr('Claude is rate-limited right now. Try again in a minute.');
      else setErr(e?.message || 'The request failed.');
    }
    setBusy(false); setLive(''); abort.current = null;
  }
  // steps are read through a ref so the saved message gets the final list
  const stepsRef = useRef([]); useEffect(() => { stepsRef.current = steps; }, [steps]);
  const stepsSnapshot = () => stepsRef.current.map((s) => s.name);

  const sug = suggestions(ctx);
  return (
    <aside className={`chat ${open ? 'open' : ''}`} aria-hidden={!open} aria-label="Ask the scout">
      <div className="chat-h">
        <div className="row" style={{ gap: 10 }}>
          <div className="chat-avatar"><Icon name="spark" /></div>
          <div><div style={{ fontWeight: 650 }}>Ask the scout</div><div className="muted" style={{ fontSize: 11.5 }}>{ctx.bundle.dealer?.name} · {ctx.masked ? 'presentation data' : ctx.projectContext ? 'live data + project history' : 'account data'}</div></div>
        </div>
        <div className="row" style={{ gap: 4 }}>
          <select className="input sm" value={tier} onChange={(e) => setTier(e.target.value)} aria-label="Answer depth" title="Thorough uses Claude's most capable model tier">
            <option value="complex">Thorough</option><option value="default">Fast</option>
          </select>
          {msgs.length > 0 && <button className="btn ghost sm" onClick={() => { setMsgs([]); setErr(''); }} title="New conversation" aria-label="New conversation"><Icon name="refresh" /></button>}
          <button className="btn ghost sm" onClick={onClose} aria-label="Close chat"><Icon name="close" /></button>
        </div>
      </div>
      <div className="chat-log" ref={scroller}>
        {msgs.length === 0 && !busy && (
          <div className="chat-empty">
            <p className="ink2">I know this account's purchase history, inventory, every scored auction week, the grading results and why the method changed{ctx.projectContext && !ctx.masked ? ', plus the full project history from the workspace' : ''}. Ask me anything.</p>
            <div className="suggest">{sug.map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}</div>
            {avail === false && <div className="banner warn" style={{ marginTop: 12 }}><Icon name="info" />Chat needs this app to be open on claude.ai, where it runs on Claude through your account.</div>}
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`msg ${m.role === 'user' ? 'user' : 'ai'}`}>
            {m.role === 'assistant' && m.steps?.length > 0 && <div className="tool-note">{[...new Set(m.steps)].map((s) => <span key={s} className="step"><Icon name="check" size={12} />{TOOL_LABEL[s] || s}</span>)}</div>}
            {m.role === 'assistant' ? <Markdown text={m.content} /> : <div>{m.content}</div>}
          </div>
        ))}
        {busy && (
          <div className="msg ai">
            {steps.length > 0 && <div className="tool-note">{steps.map((s, i) => <span key={i} className="step"><Icon name="check" size={12} />{TOOL_LABEL[s.name] || s.name}</span>)}</div>}
            {live ? <Markdown text={live} /> : <div className="thinking"><i /><i /><i /></div>}
          </div>
        )}
        {err && <div className="banner bad"><Icon name="warn" />{err}</div>}
      </div>
      <form className="chat-in" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <div className="row" style={{ alignItems: 'flex-end' }}>
        <textarea className="input grow" ref={inputRef} rows={2} value={input} placeholder="Ask about a car, a seller, the lot, or the results…" onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }} />
        {busy ? <button type="button" className="btn" onClick={() => abort.current?.abort()} aria-label="Stop"><Icon name="stop" /></button>
          : <button type="submit" className="btn primary" disabled={!input.trim()} aria-label="Send"><Icon name="send" /></button>}
        </div>
        <div className="mask-note">{ctx.masked ? 'Presentation mode: the scout only sees masked data.' : 'Answers come from this account\'s files. Check anything important against the auction listing.'}</div>
      </form>
    </aside>
  );
}

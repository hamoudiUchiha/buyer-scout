import React, { useMemo, useState, useEffect } from 'react';
import { Card, Icon, Tier, Lane, SellerClass, Pressure, Table, Tabs, Drawer, Dropzone, FitBars } from './ui.jsx';
import { WeekCycle } from './overview.jsx';
import { fmtInt, fmtMiles, fmtDate, fmtDay, fmtMoney, titleCase, vehicleName, plural } from './util.js';
import { readTabular, detectKind } from './parse.js';
import { nextAuctionDate } from './store.js';
import { SAMPLE, sampleFile } from './onboarding.jsx';

const ORD = { A: 0, B: 1, C: 2, D: 3 };

export async function readFiles(files, libs) {
  const out = [];
  for (const f of files) {
    try {
      const buf = new Uint8Array(await f.arrayBuffer());
      const rows = readTabular(f.name, buf, libs);
      out.push({ name: f.name, size: f.size, rows, kind: detectKind(rows) });
    } catch (e) { out.push({ name: f.name, size: f.size, rows: [], kind: 'unknown', error: String(e.message || e) }); }
  }
  return out;
}
const KIND_LABEL = { runlist: 'Run list', inventory: 'Inventory report', purchases: 'Purchase file', unknown: 'Not recognized' };
export function FileList({ files, onRemove }) {
  return (
    <div className="stack">
      {files.map((f, i) => (
        <div key={i} className="file-row">
          <Icon name={f.kind === 'unknown' ? 'warn' : 'check'} style={{ color: f.kind === 'unknown' ? 'var(--warn)' : 'var(--good)' }} />
          <div className="grow"><div className="name">{f.name}</div><div className="muted" style={{ fontSize: 12 }}>{KIND_LABEL[f.kind]} · {fmtInt(f.rows.length)} rows{f.error ? ` · ${f.error}` : ''}</div></div>
          {onRemove && <button className="btn ghost sm" onClick={() => onRemove(i)} aria-label={`Remove ${f.name}`}><Icon name="close" /></button>}
        </div>
      ))}
    </div>
  );
}

function StartWeek({ ctx, onDone }) {
  const [files, setFiles] = useState([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const [auction, setAuction] = useState(() => nextAuctionDate(ctx.bundle));
  const run = files.find((f) => f.kind === 'runlist'); const inv = files.find((f) => f.kind === 'inventory');
  const add = async (fs) => { const r = await readFiles(fs, ctx.libs); setFiles((cur) => [...cur, ...r]); };
  const go = async () => {
    setBusy(true); setErr('');
    try { const w = await ctx.actions.startWeek({ auction, run, inv }); onDone(w); }
    catch (e) { setErr(String(e.message || e)); }
    setBusy(false);
  };
  return (
    <Card title="Start an auction week" sub="Drop this week's run list and today's inventory report. The scout recognizes each file by its columns, scores every car with the current method and builds the run sheet.">
      {ctx.readOnly && <div className="banner warn"><Icon name="lock" />The demo dealership is read-only. Use "Add a dealership" with the sample files to run a week yourself.</div>}
      <div className="grid g2">
        <label className="field">Auction date<input className="input" type="date" value={auction} onChange={(e) => setAuction(e.target.value)} /></label>
        <div className="field"><span>Uses</span><div className="ink2" style={{ fontWeight: 400, fontSize: 13 }}>{fmtInt(ctx.D.history.length)} purchases on file · {inv ? 'the new inventory report' : ctx.D.latest ? `inventory of ${fmtDate(ctx.D.latest.date)}` : 'no inventory yet'}</div></div>
      </div>
      {ctx.bundle.dealer?.sample && <div className="banner accent"><Icon name="info" /><div>This is a sample dealership. <button className="btn sm" style={{ marginLeft: 6 }} onClick={async () => { setAuction('2026-11-25'); add([await sampleFile(SAMPLE.runlist)]); }}>Use the sample run list</button></div></div>}
      <Dropzone onFiles={add} label="Drop the run list and inventory report" hint="vehicle-search.csv and InventoryReport .xls/.xlsx · nothing leaves this browser except to your own account storage" />
      {files.length > 0 && <FileList files={files} onRemove={(i) => setFiles(files.filter((_, j) => j !== i))} />}
      {err && <div className="banner bad"><Icon name="warn" />{err}</div>}
      <div className="row between">
        <span className="muted" style={{ fontSize: 12.5 }}>{run ? `${fmtInt(run.rows.length)} cars ready to score` : 'Waiting for a run list'}</span>
        <button className="btn primary" disabled={!run || busy || ctx.readOnly} onClick={go}>{busy ? 'Scoring…' : 'Score the run list'}</button>
      </div>
    </Card>
  );
}

function CloseWeek({ ctx, week }) {
  const [files, setFiles] = useState([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const pf = files.find((f) => f.kind === 'purchases');
  const go = async () => { setBusy(true); setErr(''); try { await ctx.actions.closeWeek(week, pf); setFiles([]); } catch (e) { setErr(String(e.message || e)); } setBusy(false); };
  return (
    <Card title="After the sale: what did you actually buy?" sub={`Drop the purchase file for ${fmtDay(week.auction)}. The scout grades its own list against it, adds the buys to the history, and learns from the misses.`}>
      {ctx.bundle.dealer?.sample && week.auction === '2026-11-25' && <div className="banner accent"><Icon name="info" /><div>Sample dealership. <button className="btn sm" style={{ marginLeft: 6 }} onClick={async () => setFiles(await readFiles([await sampleFile(SAMPLE.purchases)], ctx.libs))}>Use the sample purchase file</button></div></div>}
      <Dropzone compact onFiles={async (fs) => setFiles(await readFiles(fs, ctx.libs))} label="Drop saa-purchased-vehicles.csv" hint="Same columns as the purchase history: Dealership, Auction Date, Lane/Lot, Year, Model, Miles, Vin, Sale Price" />
      {files.length > 0 && <FileList files={files} />}
      {err && <div className="banner bad"><Icon name="warn" />{err}</div>}
      <div className="row between"><span className="muted" style={{ fontSize: 12.5 }}>{pf ? plural(pf.rows.length, 'purchase') : 'Waiting for the purchase file'}</span><button className="btn primary" disabled={!pf || busy || ctx.readOnly} onClick={go}>{busy ? 'Grading…' : 'Grade this week'}</button></div>
    </Card>
  );
}

export function VehicleDrawer({ row, week, ctx, onClose }) {
  if (!row) return null;
  const masked = ctx.masked;
  return (
    <Drawer open onClose={onClose} title={<div className="stack" style={{ gap: 6 }}><div className="row"><Tier t={row.tier} /><Lane lane={row.lane} lot={row.lot} />{row.bought && <span className="chip bought">Bought</span>}{row.saved && <span className="chip accent">Saved</span>}{row.onRunSheet && <span className="chip outline">On run sheet</span>}</div><h2>{vehicleName(row)}</h2></div>}
      sub={<span className="mono">{row.vin}</span>}>
      <div className="kpi-mini">
        <div><b>{row.fit ?? '—'}</b><span>Dealer Fit / 100</span></div>
        <div><b>{fmtInt(row.miles)}</b><span>Miles</span></div>
        <div><b>{row.grade ?? '—'}</b><span>Condition grade</span></div>
        <div><b>{row.confidence ? row.confidence[0] + row.confidence.slice(1).toLowerCase() : '—'}</b><span>Confidence</span></div>
      </div>
      <div className="stack"><h3>Why it is here</h3><p className="ink2">{row.why || '—'}</p></div>
      {row.parts && (row.parts.seller !== null && row.parts.seller !== undefined) && <div className="stack"><h3>Dealer Fit breakdown</h3><FitBars parts={row.parts} /></div>}
      <div className="grid g2">
        <div className="stack"><h3>Seller</h3>
          <div><b>{ctx.sellerDisplay(row.seller)}</b></div>
          <div className="row"><SellerClass c={row.sellerClass} /><span className="ink2">{row.sellerBuys ? `${row.sellerBuys} buys on ${row.sellerDates} dates` : 'No purchases from this seller'}</span></div>
          <div className="muted" style={{ fontSize: 12.5 }}>Same model from this seller: {row.sameSellerModel || 'None'}</div>
        </div>
        <div className="stack"><h3>Inventory exposure</h3>
          <div className="row"><Pressure p={row.pressure} />{row.aging && <span className="chip bad">Aging warning</span>}</div>
          <div className="ink2">{row.sameModel ? `${row.sameModel} ${row.base} in stock` : `No ${row.base} in stock`}</div>
          {row.compAges && <div className="muted" style={{ fontSize: 12.5 }}>Ages: {row.compAges} days</div>}
        </div>
      </div>
      <div className="grid g2">
        <div className="stack"><h3>Model history</h3><div className="ink2">{row.histMatches} purchases{row.histYears ? ` · ${row.histYears}` : ''}</div>{row.histMedianMiles && <div className="muted" style={{ fontSize: 12.5 }}>Median {fmtMiles(row.histMedianMiles)} · median price {fmtMoney(row.histMedianPrice, masked)}</div>}</div>
        <div className="stack"><h3>Most likely buyer</h3><div className="ink2">{row.buyer && row.buyer !== 'UNKNOWN' ? `${row.buyer} (${String(row.buyerFit || '').split(' ')[0].toLowerCase()} fit)` : 'Not enough linked history'}</div><div className="muted" style={{ fontSize: 12.5 }}>Tie-breaker only. It never changes the priority.</div></div>
      </div>
      <div className="stack"><h3>Condition</h3><div className="ink2">{row.condition || 'No flags'}{row.condition?.includes('No grade') ? '. No condition report in the run list yet.' : ''}</div></div>
      <div className="banner"><Icon name="lock" /><div><b>Still needed before bidding.</b> Vehicle history report, full condition report, mechanical review, wholesale value, retail comps, and a maximum bid. The scout does not invent these.</div></div>
      <div className="row"><button className="btn primary" onClick={() => ctx.askAI(`Tell me about lane ${row.lane} lot ${row.lot} (${vehicleName(row)}, VIN ${row.vin}) from the ${week.auction} run list. Should the buyers research it, what are the risks, and how does it compare with what we already have in stock?`)}><Icon name="spark" />Ask the scout about this car</button></div>
    </Drawer>
  );
}

function BuysPanel({ week, ctx }) {
  const P = week.purchases;
  const on = P.filter((p) => p.onList);
  const rows = P.map((p) => ({ ...p, _tier: p.delivered?.tier || (p.replay ? p.replay.tier : null) }));
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="kpi-mini">
        <div><b>{P.length}</b><span>Cars bought</span></div>
        <div><b>{on.length}</b><span>Were in the run-list file</span></div>
        <div><b>{on.filter((p) => p.delivered && p.delivered.tier !== 'D').length}</b><span>Flagged A–C as delivered</span></div>
        <div><b>{on.filter((p) => p.delivered?.onRunSheet).length}</b><span>On the delivered run sheet</span></div>
        <div><b>{P.filter((p) => (p.replay?.sellerClass || p.delivered?.sellerClass) !== 'UNFAMILIAR').length}</b><span>From known sellers</span></div>
      </div>
      {on.length < P.length && <div className="banner warn"><Icon name="warn" /><div>{P.length - on.length} of {P.length} buys were not in the run-list file used for the scout, so they could not be ranked. They are scored afterwards with the same method for learning only.</div></div>}
      <Table rows={rows} initialSort={{ key: 'lane', dir: 'asc' }} columns={[
        { key: 'lane', label: 'Lane/Lot', sort: (p) => p.lane * 10000 + p.lot, render: (p) => <Lane lane={p.lane} lot={p.lot} /> },
        { key: 'veh', label: 'Vehicle', render: (p) => <b>{p.year} {titleCase(p.make)} {p.base}</b> },
        { key: 'seller', label: 'Seller', render: (p) => ctx.sellerDisplay(p.seller) },
        { key: 'price', label: 'Paid', align: 'r', render: (p) => fmtMoney(p.price, ctx.masked) },
        { key: 'del', label: 'As delivered', sort: (p) => ORD[p.delivered?.tier] ?? 9, render: (p) => p.delivered ? <span className="row"><Tier t={p.delivered.tier} /><span className="num">{p.delivered.fit ?? '—'}</span>{p.delivered.onRunSheet && <span className="chip outline">run sheet</span>}{p.delivered.aging && <span className="chip bad">aging</span>}</span> : <span className="chip warn">Not in file</span> },
        { key: 'rep', label: 'Current method', sort: (p) => ORD[p.replay?.tier] ?? 9, render: (p) => p.replay ? <span className="row"><Tier t={p.replay.tier} /><span className="num">{p.replay.fit}</span>{p.replay.scoredAfterwards ? <span className="muted" style={{ fontSize: 11.5 }}>scored afterwards</span> : p.replay.onRunSheet && <span className="chip outline">run sheet</span>}</span> : '—' },
        { key: 'cls', label: 'Seller class', render: (p) => <SellerClass c={p.replay?.sellerClass || p.delivered?.sellerClass} /> },
      ]} />
    </div>
  );
}

export function downloadCsv(ctx, name, rows, cols) {
  const esc = (v) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const text = [cols.map((c) => c[0]).join(','), ...rows.map((r) => cols.map((c) => esc(c[1](r))).join(','))].join('\n');
  ctx.actions.download(name, text);
}

export default function Week({ ctx, params }) {
  const { D } = ctx;
  const [sel, setSel] = useState(params?.auction || D.weeks[0]?.auction || null);
  const [tab, setTab] = useState(params?.tab || 'targets');
  const [veh, setVeh] = useState(null);
  const [showUpload, setShowUpload] = useState(!!params?.upload || !D.weeks.length);
  const [q, setQ] = useState('');
  useEffect(() => { if (params?.auction) setSel(params.auction); if (params?.upload) setShowUpload(true); }, [params]);
  const week = D.weeks.find((w) => w.auction === sel) || D.weeks[0];
  const rows = week?.rows || [];
  const filt = (arr) => { if (!q) return arr; const s = q.toLowerCase(); return arr.filter((r) => `${r.year} ${r.make} ${r.model} ${r.seller} ${r.lane}/${r.lot} ${r.vin}`.toLowerCase().includes(s)); };
  const targets = filt(rows.filter((r) => r.tier === 'A' || r.tier === 'B')).sort((a, b) => ORD[a.tier] - ORD[b.tier] || b.fit - a.fit);
  const sheet = filt(rows.filter((r) => r.onRunSheet)).sort((a, b) => a.lane - b.lane || a.lot - b.lot);
  const watch = filt(rows.filter((r) => r.tier === 'C')).sort((a, b) => b.fit - a.fit);
  const aging = filt(rows.filter((r) => r.aging)).sort((a, b) => b.fit - a.fit);
  const saved = filt(rows.filter((r) => r.saved)).sort((a, b) => a.lane - b.lane || a.lot - b.lot);
  const cols = [
    { key: 'tier', label: 'P', sort: (r) => ORD[r.tier] * 1000 - r.fit, render: (r) => <Tier t={r.tier} /> },
    { key: 'lane', label: 'Lane/Lot', sort: (r) => r.lane * 10000 + r.lot, render: (r) => <Lane lane={r.lane} lot={r.lot} /> },
    { key: 'veh', label: 'Vehicle', sort: (r) => vehicleName(r), render: (r) => <div><b>{vehicleName(r)}</b><div className="muted" style={{ fontSize: 12 }}>{fmtMiles(r.miles)}{r.grade ? ` · grade ${r.grade}` : ''}</div></div> },
    { key: 'seller', label: 'Seller', sort: (r) => r.sellerBuys || 0, render: (r) => <div><div>{ctx.sellerDisplay(r.seller)}</div><div className="row" style={{ marginTop: 2 }}><SellerClass c={r.sellerClass} />{r.sellerBuys ? <span className="muted" style={{ fontSize: 12 }}>{r.sellerBuys}/{r.sellerDates}</span> : null}</div></div> },
    { key: 'fit', label: 'Fit', align: 'r', render: (r) => <b>{r.fit ?? '—'}</b> },
    { key: 'sameModel', label: 'In stock', align: 'r', render: (r) => <span title={r.compAges ? `Ages ${r.compAges}d` : ''}>{r.sameModel || 0}</span> },
    { key: 'pressure', label: 'Pressure', render: (r) => <span className="row"><Pressure p={r.pressure} />{r.aging && <span className="chip bad">aging</span>}</span> },
    { key: 'why', label: 'Why', nosort: true, cls: 'why', render: (r) => <>{r.bought && <span className="chip bought" style={{ marginRight: 6 }}>Bought</span>}{r.saved && <span className="chip accent" style={{ marginRight: 6 }}>Saved</span>}{r.why}</> },
  ];
  if (!week) return (<><Header ctx={ctx} /><StartWeek ctx={ctx} onDone={(w) => { setSel(w.auction); setShowUpload(false); }} /></>);
  const graded = week.purchases?.length > 0;
  const tabs = [
    { id: 'targets', label: 'Top targets', n: targets.length }, { id: 'sheet', label: 'Auction-day run sheet', n: sheet.length },
    { id: 'watch', label: 'Watch list', n: watch.length }, { id: 'aging', label: 'Aging warnings', n: aging.length }, { id: 'saved', label: 'Saved', n: saved.length },
    ...(graded ? [{ id: 'buys', label: 'Actual buys', n: week.purchases.length }] : []),
  ];
  return (
    <>
      <div className="row between" style={{ alignItems: 'flex-end' }}>
        <div className="stack" style={{ gap: 4 }}>
          <div className="eyebrow">Auction week {week.week}</div>
          <h1>{fmtDay(week.auction)}</h1>
          <p className="ink2">{fmtInt(week.runListRows)} cars on the run list · {week.tiers.A} A · {week.tiers.B} B · {week.tiers.C} C · scored with {week.version} on {fmtInt(week.historyRows)} past purchases</p>
        </div>
        <div className="row">
          <select className="input" style={{ width: 'auto' }} value={week.auction} onChange={(e) => { setSel(e.target.value); setTab('targets'); }} aria-label="Choose auction week">
            {D.weeks.map((w) => <option key={w.auction} value={w.auction}>Week {w.week} · {fmtDate(w.auction, true)}{w.purchases?.length ? ' · graded' : ''}</option>)}
          </select>
          <button className="btn" onClick={() => setShowUpload((x) => !x)}><Icon name="plus" />New week</button>
        </div>
      </div>
      {showUpload && <StartWeek ctx={ctx} onDone={(w) => { setSel(w.auction); setShowUpload(false); setTab('targets'); }} />}
      <WeekCycle week={week} ctx={ctx} />
      {week.dq?.length > 0 && <div className="banner warn"><Icon name="warn" /><div><b>Data checks.</b> {week.dq.join('. ')}.</div></div>}
      {!graded && (week.auction <= new Date().toISOString().slice(0, 10) || ctx.bundle.dealer?.sample) && <CloseWeek ctx={ctx} week={week} />}
      <Card>
        <div className="row between">
          <Tabs tabs={tabs} value={tab} onChange={setTab} />
          <div className="row">
            <input className="input" style={{ width: 220 }} placeholder="Filter by model, seller, lane…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter vehicles" />
            {tab === 'sheet' && <button className="btn sm" onClick={() => downloadCsv(ctx, `run-sheet-${week.auction}.csv`, sheet, [['Lane', (r) => r.lane], ['Lot', (r) => r.lot], ['Priority', (r) => r.tier], ['Vehicle', vehicleName], ['Miles', (r) => r.miles], ['Seller', (r) => ctx.sellerDisplay(r.seller)], ['Seller class', (r) => r.sellerClass], ['Dealer Fit', (r) => r.fit], ['Inventory pressure', (r) => r.pressure], ['Note', (r) => [r.aging ? 'AGING WARNING' : '', r.saved ? 'SAVED' : '', r.why].filter(Boolean).join('; ')], ['VIN', (r) => r.vin]])}><Icon name="download" />Export run sheet</button>}
          </div>
        </div>
        {tab === 'targets' && (targets.length ? <Table rows={targets} columns={cols} onRow={setVeh} rowClass={(r) => (r.bought ? 'bought' : '')} /> : <div className="empty">No A or B targets this week. The watch list has the best of the rest.</div>)}
        {tab === 'sheet' && <><p className="muted" style={{ fontSize: 12.5 }}>All A/B, the best C cars (fit 58+, known seller, two per model) and every Saved car, in lane and lot order for auction day.</p><Table rows={sheet} columns={cols} onRow={setVeh} initialSort={{ key: 'lane', dir: 'asc' }} rowClass={(r) => (r.bought ? 'bought' : '')} maxHeight={720} /></>}
        {tab === 'watch' && <Table rows={watch} columns={cols} onRow={setVeh} limit={60} rowClass={(r) => (r.bought ? 'bought' : '')} />}
        {tab === 'aging' && <><p className="muted" style={{ fontSize: 12.5 }}>Cars the dealer historically buys, where the same model is already aging on the lot (median comparable age over 1.5× the lot median, or a single unit past p75). The warning drops priority two tiers.</p><Table rows={aging} columns={cols} onRow={setVeh} limit={60} rowClass={(r) => (r.bought ? 'bought' : '')} /></>}
        {tab === 'saved' && (saved.length ? <><p className="muted" style={{ fontSize: 12.5 }}>Cars the buyers saved on the auction site before the sale. Saved puts a car on the run sheet but never changes its score.</p><Table rows={saved} columns={cols} onRow={setVeh} rowClass={(r) => (r.bought ? 'bought' : '')} /></> : <div className="empty">No Saved cars in this run list.</div>)}
        {tab === 'buys' && graded && <BuysPanel week={week} ctx={ctx} />}
      </Card>
      {veh && <VehicleDrawer row={veh} week={week} ctx={ctx} onClose={() => setVeh(null)} />}
    </>
  );
}
function Header() { return <div className="stack" style={{ gap: 4 }}><div className="eyebrow">Auction week</div><h1>No auction week yet</h1></div>; }

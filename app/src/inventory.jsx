import React, { useMemo, useState } from 'react';
import { Card, Stat, Icon, Pressure, SellerClass, Table, Tabs } from './ui.jsx';
import { Chart, axisStyle, tooltipStyle } from './charts.jsx';
import { AgeHistogram, ConcentrationTreemap, PurchasesChart } from './overview.jsx';
import { snapshotTrend, snapshotDiff, buyerTable } from './metrics.js';
import { getBuyerCodes } from './engine.js';
import { fmtInt, fmtDate, fmtMiles, fmtMoney, fmtMoneyK, pct, titleCase, median, sum, countBy } from './util.js';

function TrendCharts({ trend }) {
  const mk = (key, name, color) => (t) => ({
    grid: { left: 36, right: 10, top: 14, bottom: 26 }, tooltip: { trigger: 'axis', ...tooltipStyle(t) },
    xAxis: { ...axisStyle(t), type: 'category', data: trend.map((x) => fmtDate(x.date)) },
    yAxis: { ...axisStyle(t), type: 'value', scale: true },
    series: [{ name, type: 'line', data: trend.map((x) => x[key]), symbolSize: 8, lineStyle: { width: 2, color: t[color] || color }, itemStyle: { color: t[color] || color }, areaStyle: { opacity: 0.08, color: t[color] || color } }],
  });
  return (
    <div className="grid g3">
      <div><div className="eyebrow" style={{ marginBottom: 4 }}>Cars in stock</div><Chart option={useMemo(() => mk('units', 'Cars', 'accent'), [trend])} height={150} ariaLabel="Units in stock over time" /></div>
      <div><div className="eyebrow" style={{ marginBottom: 4 }}>Median days in stock</div><Chart option={useMemo(() => mk('median', 'Median age', 'bought'), [trend])} height={150} ariaLabel="Median age over time" /></div>
      <div><div className="eyebrow" style={{ marginBottom: 4 }}>Cars over 90 days</div><Chart option={useMemo(() => mk('over90', 'Over 90 days', 'bad'), [trend])} height={150} ariaLabel="Units over 90 days over time" /></div>
    </div>
  );
}

export function Inventory({ ctx }) {
  const { D, masked } = ctx;
  const [tab, setTab] = useState('models');
  const [q, setQ] = useState('');
  const trend = useMemo(() => snapshotTrend(D.snapshots), [D.snapshots]);
  const diff = useMemo(() => snapshotDiff(D.snapshots[D.snapshots.length - 2], D.latest), [D.snapshots, D.latest]);
  if (!D.inv) return <Card title="Inventory"><div className="empty">No inventory report yet.</div></Card>;
  const inv = D.inv; const units = D.units;
  const models = [...inv.models.values()].map((m) => ({ ...m, hist: D.prof?.prof.get(m.key)?.purchases || 0, histDates: D.prof?.prof.get(m.key)?.dates || 0 }));
  const cost = sum(units.map((u) => (u.cost || 0) + (u.repairs || 0)));
  const spread = sum(units.map((u) => (u.internet && u.cost ? u.internet - u.cost - (u.repairs || 0) : 0)));
  const priced = units.filter((u) => u.cost).length;
  const filt = q ? units.filter((u) => `${u.year} ${u.make} ${u.model} ${u.trim} ${u.stock} ${u.vin6}`.toLowerCase().includes(q.toLowerCase())) : units;
  return (
    <>
      <div className="stack" style={{ gap: 4 }}><div className="eyebrow">Inventory · report of {fmtDate(D.latest.date, true)}</div><h1>{inv.base.total} cars on the lot</h1>
        <p className="ink2">{D.latest.rows} rows in the report, {D.latest.excluded} duplicate or internal records excluded (stock numbers starting {(ctx.bundle.dealer.dupPrefixes || []).join(', ') || 'none set'}). Age is days since purchase for cars still on the lot, not days to sell.</p></div>
      <div className="stats">
        <Stat label="Median age" value={Math.round(inv.base.median)} unit="d" detail={`Mean ${Math.round(inv.base.mean)}d`} />
        <Stat label="p25 / p75" value={`${Math.round(inv.base.p25)} / ${Math.round(inv.base.p75)}`} unit="d" detail="A quarter of the lot is older than p75" />
        <Stat label="Oldest unit" value={inv.base.max} unit="d" detail={(() => { const u = units.find((x) => x.age === inv.base.max); return u ? `${u.year} ${titleCase(u.make)} ${u.model}` : ''; })()} />
        <Stat label="Over 90 days" value={units.filter((u) => u.age > 90).length} detail={`${units.filter((u) => u.age > 180).length} over 180 days`} />
        <Stat label="Known cost basis" value={masked ? '$•••' : priced ? fmtMoneyK(cost) : '—'} detail={masked ? 'Hidden in presentation mode' : `${priced} of ${units.length} units have a purchase price`} />
        <Stat label="Asking-price spread" value={masked ? '$•••' : priced ? fmtMoneyK(spread) : '—'} detail="Internet price minus cost and repairs. Not realized profit." />
      </div>
      {trend.length > 1 && <Card title="Inventory week over week" sub={`${trend.length} snapshots${diff ? ` · since ${fmtDate(D.snapshots[D.snapshots.length - 2].date)}: ${diff.added.length} new, ${diff.left.length} no longer present (not assumed sold)` : ''}`}><TrendCharts trend={trend} /></Card>}
      <div className="grid g-7-5">
        <Card title="Age profile by buyer"><AgeHistogram units={units} inv={inv} height={280} /></Card>
        <Card title="Concentration"><ConcentrationTreemap inv={inv} height={260} /></Card>
      </div>
      <Card>
        <div className="row between">
          <Tabs value={tab} onChange={setTab} tabs={[{ id: 'models', label: 'By model', n: models.length }, { id: 'units', label: 'All cars', n: units.length }, ...(diff ? [{ id: 'moves', label: 'In and out', n: diff.added.length + diff.left.length }] : [])]} />
          {tab === 'units' && <input className="input" style={{ width: 220 }} placeholder="Search stock, model, VIN…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search inventory" />}
        </div>
        {tab === 'models' && <Table rows={models} initialSort={{ key: 'units', dir: 'desc' }} columns={[
          { key: 'base', label: 'Make / model', sort: (m) => m.mk + m.base, render: (m) => <b>{titleCase(m.mk)} {m.base}</b> },
          { key: 'units', label: 'Units', align: 'r' },
          { key: 'medianAge', label: 'Median age', align: 'r', render: (m) => `${Math.round(m.medianAge)}d` },
          { key: 'oldest', label: 'Oldest', align: 'r', render: (m) => <span className={m.oldest > inv.base.p75 ? 'chip bad' : ''}>{m.oldest}d</span> },
          { key: 'ages', label: 'Ages', nosort: true, render: (m) => <span className="mono muted">{m.ages.join(', ')}</span> },
          { key: 'hist', label: 'Past buys', align: 'r', render: (m) => m.hist ? `${m.hist} (${m.histDates} dates)` : '0' },
          { key: 'concern', label: 'Concern', sort: (m) => ({ HIGH: 0, MODERATE: 1, LOW: 2 })[m.concern], render: (m) => <Pressure p={m.concern} /> },
        ]} />}
        {tab === 'units' && <Table rows={filt} limit={80} initialSort={{ key: 'age', dir: 'desc' }} columns={[
          { key: 'stock', label: 'Stock #', render: (u) => <span className="mono">{u.stock || '—'}</span> },
          { key: 'veh', label: 'Vehicle', sort: (u) => `${u.make}${u.model}`, render: (u) => <div><b>{u.year} {titleCase(u.make)} {u.model}</b><div className="muted" style={{ fontSize: 12 }}>{u.trim}</div></div> },
          { key: 'miles', label: 'Miles', align: 'r', render: (u) => fmtInt(u.miles) },
          { key: 'age', label: 'Age', align: 'r', render: (u) => <span className={u.age > inv.base.p75 ? 'chip bad' : u.age > inv.base.median ? 'chip warn' : ''}>{u.age}d</span> },
          { key: 'buyer', label: 'Buyer', render: (u) => u.buyer && u.buyer !== 'UNKNOWN' ? `Buyer ${u.buyer}` : <span className="muted">—</span> },
          { key: 'cost', label: 'Cost', align: 'r', render: (u) => fmtMoney(u.cost, masked) },
          { key: 'internet', label: 'Internet price', align: 'r', render: (u) => fmtMoney(u.internet, masked) },
          { key: 'vin', label: 'VIN', nosort: true, render: (u) => <span className="mono muted">{u.vin || `…${u.vin6}`}</span> },
        ]} />}
        {tab === 'moves' && diff && (
          <div className="grid g2">
            <div className="stack"><h3>New since {fmtDate(D.snapshots[D.snapshots.length - 2].date)} ({diff.added.length})</h3><Table maxHeight={360} rows={diff.added} columns={[{ key: 'veh', label: 'Vehicle', render: (u) => `${u.year} ${titleCase(u.make)} ${u.model}` }, { key: 'age', label: 'Age', align: 'r', render: (u) => `${u.age}d` }, { key: 'buyer', label: 'Buyer', render: (u) => u.buyer !== 'UNKNOWN' ? u.buyer : '—' }]} /></div>
            <div className="stack"><h3>No longer present ({diff.left.length})</h3><Table maxHeight={360} rows={diff.left} columns={[{ key: 'veh', label: 'Vehicle', render: (u) => `${u.year} ${titleCase(u.make)} ${u.model}` }, { key: 'age', label: 'Last age', align: 'r', render: (u) => `${u.age}d` }, { key: 'buyer', label: 'Buyer', render: (u) => u.buyer !== 'UNKNOWN' ? u.buyer : '—' }]} /><p className="muted" style={{ fontSize: 12 }}>Without sold data these are not assumed sold.</p></div>
          </div>
        )}
      </Card>
    </>
  );
}

function ParetoChart({ sellers, name }) {
  const opt = useMemo(() => (t) => {
    const top = sellers.slice(0, 20); const total = sum(sellers.map((s) => s.purchases)); let c = 0;
    return {
      grid: { left: 40, right: 12, top: 30, bottom: 90 }, tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, ...tooltipStyle(t) },
      legend: { top: 0, left: 0, textStyle: { color: t.ink2, fontSize: 11 }, itemWidth: 10, itemHeight: 10, icon: 'roundRect', data: ['Preferred', 'Familiar'] },
      xAxis: { ...axisStyle(t), type: 'category', data: top.map((s) => name(s.seller)), axisLabel: { rotate: 50, color: t.ink3, fontSize: 10.5, width: 110, overflow: 'truncate' } },
      yAxis: { ...axisStyle(t), type: 'value', name: 'Purchases', minInterval: 1 },
      series: [
        { name: 'Preferred', type: 'bar', stack: 's', data: top.map((s) => (s.cls === 'PREFERRED' ? s.purchases : '-')), itemStyle: { color: t.s[2], borderRadius: [3, 3, 0, 0] } },
        { name: 'Familiar', type: 'bar', stack: 's', data: top.map((s) => (s.cls === 'FAMILIAR' ? s.purchases : '-')), itemStyle: { color: t.s[0], borderRadius: [3, 3, 0, 0] } },
      ],
    };
  }, [sellers]);
  return <Chart option={opt} height={330} ariaLabel="Purchases by seller" />;
}

export function Sellers({ ctx }) {
  const { D } = ctx;
  const week = D.weeks[0];
  const sellers = useMemo(() => (D.prof ? [...D.prof.sellers.values()].sort((a, b) => b.purchases - a.purchases || b.dates - a.dates) : []), [D.prof]);
  const runCount = useMemo(() => { const c = {}; for (const r of week?.rows || []) { const k = String(r.seller || '').toUpperCase().replace(/[^A-Z0-9&/ -]/g, '').replace(/\s+/g, ' ').trim(); c[k] = (c[k] || 0) + 1; } return c; }, [week]);
  const pairs = useMemo(() => { if (!D.prof) return []; return [...D.prof.sm.entries()].filter(([, v]) => v[0] >= 2).map(([k, v]) => { const [s, mk, b] = k.split('|'); return { seller: s, mk, base: b, n: v[0], d: v[1] }; }).sort((a, b) => b.n - a.n); }, [D.prof]);
  if (!sellers.length) return <Card title="Sellers"><div className="empty">Upload purchase history to see seller relationships.</div></Card>;
  const total = sum(sellers.map((s) => s.purchases));
  const repeat = sum(sellers.filter((s) => s.purchases >= 2).map((s) => s.purchases));
  const top5 = sum(sellers.slice(0, 5).map((s) => s.purchases));
  const pref = sellers.filter((s) => s.cls === 'PREFERRED');
  return (
    <>
      <div className="stack" style={{ gap: 4 }}><div className="eyebrow">Seller / source relationships</div><h1>{sellers.length} sellers in the history</h1>
        <p className="ink2">Seller fit is 30 of the 100 Dealer Fit points. PREFERRED means purchases on 3 or more auction dates, FAMILIAR at least one purchase, UNFAMILIAR none.</p></div>
      <div className="stats">
        <Stat label="Buys from repeat sellers" value={pct(repeat / total)} detail={`${repeat} of ${total} purchases came from sellers used 2+ times (owner's estimate 80–85%)`} tone="delta-good" />
        <Stat label="Preferred sellers" value={pref.length} detail={`${sum(pref.map((s) => s.purchases))} purchases (${pct(sum(pref.map((s) => s.purchases)) / total)})`} />
        <Stat label="Top 5 sellers' share" value={pct(top5 / total)} detail="Relationships are broad, not concentrated" />
        <Stat label="Repeat seller × model pairs" value={pairs.length} detail="Same model bought twice or more from one seller" />
      </div>
      <div className="grid g-7-5">
        <Card title="Top 20 sellers by purchases"><ParetoChart sellers={sellers} name={ctx.sellerName} /></Card>
        <Card title="Repeat seller × model patterns" sub="Earns up to 6 extra seller points.">
          <Table maxHeight={330} rows={pairs} columns={[{ key: 'seller', label: 'Seller', render: (p) => ctx.sellerName(p.seller) }, { key: 'base', label: 'Model', render: (p) => <b>{p.base}</b> }, { key: 'n', label: 'Buys', align: 'r' }, { key: 'd', label: 'Dates', align: 'r' }]} />
        </Card>
      </div>
      <Card title="Seller profile" sub={week ? `Run-list cars column counts this seller's cars that made the scout's list for ${fmtDate(week.auction)}.` : ''}>
        <Table rows={sellers} limit={40} columns={[
          { key: 'seller', label: 'Seller / source', sort: (s) => ctx.sellerName(s.seller), render: (s) => <b>{ctx.sellerName(s.seller)}</b> },
          { key: 'cls', label: 'Class', render: (s) => <SellerClass c={s.cls} /> },
          { key: 'purchases', label: 'Buys', align: 'r' },
          { key: 'dates', label: 'Dates', align: 'r' },
          { key: 'last', label: 'Last buy', align: 'r', render: (s) => fmtDate(new Date(s.last * 86400000).toISOString()) },
          { key: 'models', label: 'Common models', nosort: true, render: (s) => <span className="ink2" style={{ fontSize: 12.5 }}>{s.models.slice(0, 4).map(([m, n]) => (n > 1 ? `${m} ×${n}` : m)).join(', ')}</span> },
          { key: 'buyers', label: 'Linked buyers', nosort: true, render: (s) => <span className="muted" style={{ fontSize: 12.5 }}>{Object.entries(s.buyers).filter(([b]) => b !== 'UNKNOWN').map(([b, n]) => `${b} ${n}`).join(' · ') || '—'}</span> },
          { key: 'run', label: 'On list', align: 'r', sort: (s) => runCount[s.seller] || 0, render: (s) => runCount[s.seller] || '—' },
        ]} />
      </Card>
      <Card title="Purchases per auction"><PurchasesChart history={D.history} /></Card>
    </>
  );
}

export function Buyers({ ctx }) {
  const { D, masked } = ctx;
  const rows = useMemo(() => buyerTable(D.history, D.units, ctx.sellerName), [D]);
  const linked = sum(rows.map((r) => r.linked));
  const codes = getBuyerCodes();
  const opt = useMemo(() => (t) => {
    const B = getBuyerCodes();
    const buckets = [[0, 30], [30, 60], [60, 90], [90, 180], [180, 99999]]; const lab = ['0–29d', '30–59d', '60–89d', '90–179d', '180d+'];
    return {
      grid: { left: 36, right: 10, top: 30, bottom: 26 }, legend: { top: 0, left: 0, textStyle: { color: t.ink2, fontSize: 11 }, itemWidth: 10, itemHeight: 10, icon: 'roundRect' },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, ...tooltipStyle(t) },
      xAxis: { ...axisStyle(t), type: 'category', data: B.map((b) => `Buyer ${b}`) }, yAxis: { ...axisStyle(t), type: 'value', minInterval: 1 },
      series: lab.map((l, i) => ({ name: l, type: 'bar', stack: 'a', data: B.map((b) => D.units.filter((u) => u.buyer === b && u.age >= buckets[i][0] && u.age < buckets[i][1]).length), itemStyle: { color: ['#cde2fb', '#86b6ef', '#3987e5', '#1c5cab', '#0d366b'][i], borderColor: t.panel, borderWidth: 1 } })),
    };
  }, [D]);
  return (
    <>
      <div className="stack" style={{ gap: 4 }}><div className="eyebrow">Buyers</div><h1>{codes.length ? codes.map((c) => `Buyer ${c}`).join(', ').replace(/, ([^,]*)$/, ' and $1') : 'No buyer prefixes set'}</h1>
        <p className="ink2">Buyers are identified by the inventory stock-number prefix ({codes.map((c) => `${c}-`).join(', ')}). A purchase is linked to a buyer only through a unique VIN match to that buyer's stock record; {fmtInt(D.history.length - linked)} of {fmtInt(D.history.length)} purchases stay unknown. Buyer Fit is a tie-breaker only.</p></div>
      <Card title="Buyer comparison">
        <Table maxHeight={400} rows={rows} columns={[
          { key: 'buyer', label: 'Buyer', render: (r) => <b>Buyer {r.buyer}</b> },
          { key: 'linked', label: 'Linked buys', align: 'r' },
          { key: 'models', label: 'Common models', nosort: true, render: (r) => r.models.map(([m, n]) => `${m} ×${n}`).join(', ') || '—' },
          { key: 'years', label: 'Typical years', render: (r) => (r.years ? `${Math.round(r.years[0])}–${Math.round(r.years[1])}` : '—') },
          { key: 'miles', label: 'Median miles', align: 'r', render: (r) => fmtInt(r.miles) },
          { key: 'price', label: 'Median paid', align: 'r', render: (r) => fmtMoney(r.price, masked) },
          { key: 'sellers', label: 'Common sellers', nosort: true, render: (r) => <span className="ink2" style={{ fontSize: 12.5 }}>{r.sellers.map(([s, n]) => `${s} (${n})`).join(', ') || '—'}</span> },
          { key: 'units', label: 'In stock', align: 'r' },
          { key: 'invAge', label: 'Median stock age', align: 'r', render: (r) => (r.invAge === null ? '—' : `${Math.round(r.invAge)}d`) },
        ]} />
      </Card>
      <div className="grid g2">
        <Card title="Stock age by buyer" sub="Current inventory only."><Chart option={opt} height={280} ariaLabel="Stock age by buyer" /></Card>
        <Card title="Is buyer behavior strong enough to weight more?">
          <div className="ink2" style={{ display: 'grid', gap: 8, fontSize: 13 }}>
            <p>{linked} of {D.history.length} purchases are linked to a buyer, and most links are cars still in stock, so the profiles describe what each buyer holds more than what each buyer sells.</p>
            <p>Buyer Fit stays a tie-breaker until each buyer has 20+ linked purchases and it predicts the buyer better than chance.</p>
          </div>
        </Card>
      </div>
    </>
  );
}

import React, { useMemo } from 'react';
import { Card, Stat, Icon, Tier, Pressure, Table } from './ui.jsx';
import { Chart, Spark, axisStyle, tooltipStyle } from './charts.jsx';
import { ageBuckets, snapshotTrend, captureCurve, repeatShareByDate, liveInsights } from './metrics.js';
import { getBuyerCodes } from './engine.js';
import { fmtInt, fmtDate, fmtDay, pct, fmtMoneyK, titleCase, sum } from './util.js';

export function WeekCycle({ week, ctx, compact }) {
  if (!week) return null;
  const graded = week.purchases?.length > 0;
  const past = week.auction <= new Date().toISOString().slice(0, 10);
  const steps = [
    { t: 'Run list', s: `${fmtInt(week.runListRows)} cars`, st: 'done' },
    { t: 'Inventory', s: `Report of ${fmtDate(week.inventoryDate)}`, st: 'done' },
    { t: 'Scout ranked', s: `${week.version} · ${(week.tiers.A || 0) + (week.tiers.B || 0)} A/B · ${week.tiers.C || 0} C`, st: 'done' },
    { t: 'Auction', s: fmtDay(week.auction), st: past ? 'done' : 'now' },
    { t: 'Actual buys', s: graded ? `${week.purchases.length} bought · graded` : past ? 'Upload the purchase file' : 'After the sale', st: graded ? 'done' : past ? 'now' : '' },
  ];
  return (
    <div className="cycle" aria-label="Auction week progress">
      {steps.map((s, i) => (
        <div key={s.t} className={`step ${s.st}`}>
          <div className="t"><span className="ic">{s.st === 'done' ? <Icon name="check" size={11} /> : i + 1}</span>{s.t}</div>
          <div className="s">{s.s}</div>
        </div>
      ))}
    </div>
  );
}

const RAMP = ['#cde2fb', '#9ec5f4', '#6da7ec', '#3987e5', '#256abf', '#184f95', '#0d366b'];
function rampColor(x, lo, hi) { const t = Math.max(0, Math.min(1, (x - lo) / ((hi - lo) || 1))); return RAMP[Math.round(t * (RAMP.length - 1))]; }

export function AgeHistogram({ units, inv, height = 250 }) {
  const opt = useMemo(() => (t) => {
    const b = ageBuckets(units);
    const codes = getBuyerCodes(); const names = { UNKNOWN: 'No buyer prefix' }; const colors = { UNKNOWN: t.tier.D };
    codes.forEach((c, i) => { names[c] = `Buyer ${c}`; colors[c] = t.s[i % t.s.length]; });
    return {
      grid: { left: 36, right: 12, top: 30, bottom: 36 }, tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, ...tooltipStyle(t) },
      legend: { top: 0, left: 0, itemWidth: 10, itemHeight: 10, textStyle: { color: t.ink2, fontSize: 11 }, icon: 'roundRect' },
      xAxis: { ...axisStyle(t), type: 'category', data: b.labels.map((l) => l + 'd'), name: 'Days in stock', nameLocation: 'middle', nameGap: 26 },
      yAxis: { ...axisStyle(t), type: 'value', minInterval: 1 },
      series: Object.entries(b.byBuyer).map(([k, v]) => ({ name: names[k], type: 'bar', stack: 'age', data: v, barWidth: '62%', itemStyle: { color: colors[k], borderColor: t.panel, borderWidth: 1 }, emphasis: { focus: 'series' } })),
    };
  }, [units]);
  return <Chart option={opt} height={height} ariaLabel="Inventory age distribution by buyer" />;
}

export function ConcentrationTreemap({ inv, height = 300, onPick }) {
  const opt = useMemo(() => (t) => {
    const models = [...inv.models.values()];
    const byMake = {};
    for (const m of models) (byMake[m.mk] ||= []).push(m);
    const hi = Math.max(inv.agingLine * 1.4, 120);
    const data = Object.entries(byMake).map(([mk, ms]) => ({
      name: titleCase(mk), value: sum(ms.map((m) => m.units)),
      children: ms.map((m) => ({ name: m.base, value: m.units, med: m.medianAge, oldest: m.oldest, itemStyle: { color: rampColor(m.medianAge, 0, hi) }, label: { color: m.medianAge > hi * 0.5 ? '#fff' : '#0e1621' } })),
    })).sort((a, b) => b.value - a.value);
    return {
      tooltip: { ...tooltipStyle(t), formatter: (p) => p.data.med !== undefined ? `<b>${p.name}</b><br/>${p.value} in stock<br/>Median age ${Math.round(p.data.med)} days<br/>Oldest ${p.data.oldest} days` : `<b>${p.name}</b><br/>${p.value} in stock` },
      series: [{
        type: 'treemap', roam: false, nodeClick: false, breadcrumb: { show: false }, width: '100%', height: '100%', top: 0, left: 0, right: 0, bottom: 0,
        label: { show: true, fontSize: 11, formatter: (p) => `${p.name}\n${p.value}` , fontFamily: t.font },
        upperLabel: { show: true, height: 18, color: t.ink2, fontSize: 11, fontWeight: 600, backgroundColor: 'transparent' },
        levels: [{ itemStyle: { borderColor: t.panel, borderWidth: 3, gapWidth: 3 } }, { itemStyle: { borderColor: t.panel2, borderWidth: 1, gapWidth: 1 }, upperLabel: { show: true } }, { itemStyle: { borderWidth: 0 } }],
        itemStyle: { color: t.panel2 },
        data,
      }],
    };
  }, [inv]);
  return (
    <div className="stack">
      <Chart option={opt} height={height} ariaLabel="Inventory concentration by make and model" />
      <div className="legend"><span>Median days in stock</span>{[0, 30, 60, 90, 120].map((d, i) => <span key={d}><i style={{ background: rampColor(d, 0, Math.max(inv.agingLine * 1.4, 120)) }} />{i === 4 ? `${d}+` : d}</span>)}</div>
    </div>
  );
}

export function CaptureChart({ summary, height = 280 }) {
  const opt = useMemo(() => (t) => {
    const series = [];
    if (summary.replay) series.push({ name: 'Current method (v2.3), replayed', type: 'line', data: captureCurve(summary.replay.pct), showSymbol: false, lineStyle: { width: 2.5, color: t.accent }, itemStyle: { color: t.accent }, areaStyle: { color: t.accent, opacity: 0.08 } });
    series.push({ name: 'Lists as delivered each week', type: 'line', data: captureCurve(summary.delivered.pct), showSymbol: false, lineStyle: { width: 2, color: t.s[1] }, itemStyle: { color: t.s[1] } });
    series.push({ name: 'Random order', type: 'line', data: [[0, 0], [100, 100]], showSymbol: false, lineStyle: { width: 1.5, type: 'dashed', color: t.ink3 }, itemStyle: { color: t.ink3 } });
    return {
      grid: { left: 44, right: 16, top: 36, bottom: 40 }, legend: { top: 0, left: 0, textStyle: { color: t.ink2, fontSize: 11 }, itemWidth: 16, itemHeight: 3 },
      tooltip: { trigger: 'axis', ...tooltipStyle(t), valueFormatter: (v) => `${Math.round(v)}%` },
      xAxis: { ...axisStyle(t), type: 'value', min: 0, max: 100, name: 'Share of the run list reviewed, best Dealer Fit first', nameLocation: 'middle', nameGap: 26, axisLabel: { formatter: '{value}%', color: t.ink3, fontSize: 11 } },
      yAxis: { ...axisStyle(t), type: 'value', min: 0, max: 100, axisLabel: { formatter: '{value}%', color: t.ink3, fontSize: 11 } },
      series,
    };
  }, [summary]);
  return <Chart option={opt} height={height} ariaLabel="Capture curve: share of actual buys found versus share of the run list reviewed" />;
}

export function PurchasesChart({ history, height = 230 }) {
  const opt = useMemo(() => (t) => {
    const rows = repeatShareByDate(history);
    return {
      grid: { left: 34, right: 10, top: 30, bottom: 30 }, legend: { top: 0, left: 0, textStyle: { color: t.ink2, fontSize: 11 }, itemWidth: 10, itemHeight: 10, icon: 'roundRect' },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, ...tooltipStyle(t) },
      xAxis: { ...axisStyle(t), type: 'category', data: rows.map((r) => fmtDate(r.date)) },
      yAxis: { ...axisStyle(t), type: 'value', minInterval: 1 },
      series: [
        { name: 'From a seller bought from before', type: 'bar', stack: 'b', data: rows.map((r) => r.known), itemStyle: { color: t.s[0], borderColor: t.panel, borderWidth: 1 } },
        { name: 'From a first-time seller', type: 'bar', stack: 'b', data: rows.map((r) => r.buys - r.known), itemStyle: { color: t.s[3], borderColor: t.panel, borderWidth: 1 } },
      ],
    };
  }, [history]);
  return <Chart option={opt} height={height} ariaLabel="Purchases per auction, repeat versus first-time sellers" />;
}

export function FindingsFeed({ items, max = 6 }) {
  return (
    <div>
      {items.slice(0, max).map((f, i) => (
        <div key={i} className={`finding ${f.severity}`}>
          <div className="stripe" />
          <div>
            <div className="row between"><h4>{f.title}</h4>{f.date && <span className="muted" style={{ fontSize: 11.5 }}>{fmtDate(f.date)}</span>}</div>
            <p>{f.body}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function MiniTimeline({ versions, proposals }) {
  return (
    <div className="timeline">
      {versions.map((v) => (
        <div key={v.v} className={`tl-item ${v.status === 'current' ? 'current' : ''}`}>
          <div className="tl-date"><div className="mono" style={{ fontWeight: 600 }}>{v.v}</div><div className="muted" style={{ fontSize: 11.5 }}>{fmtDate(v.date)}</div></div>
          <div className="tl-rail"><div className="tl-node" /></div>
          <div className="tl-body" style={{ paddingBottom: 14 }}><div style={{ fontWeight: 600 }}>{v.label}{v.status === 'current' && <span className="chip accent" style={{ marginLeft: 8 }}>In use</span>}</div><div className="ink2" style={{ fontSize: 12.5 }}>{v.trigger}</div></div>
        </div>
      ))}
      {proposals.length > 0 && (
        <div className="tl-item proposed">
          <div className="tl-date"><div className="mono" style={{ fontWeight: 600 }}>next</div><div className="muted" style={{ fontSize: 11.5 }}>proposed</div></div>
          <div className="tl-rail"><div className="tl-node" /></div>
          <div className="tl-body" style={{ paddingBottom: 0 }}><div style={{ fontWeight: 600 }}>{proposals.length} changes waiting for evidence or approval</div><div className="ink2" style={{ fontSize: 12.5 }}>{proposals.map((p) => p.title).slice(0, 2).join('; ')}…</div></div>
        </div>
      )}
    </div>
  );
}

export default function Overview({ ctx }) {
  const { bundle, D, masked, go } = ctx;
  const week = D.weeks[0];
  const ev = D.evaluation.summary;
  const trend = useMemo(() => snapshotTrend(D.snapshots), [D.snapshots]);
  const insights = useMemo(() => [...liveInsights(D, ctx.sellerName), ...(bundle.knowledge?.findings || [])], [D, bundle]);
  const inv = D.inv;
  if (!inv && !D.history.length) return <EmptyAccount ctx={ctx} />;
  const p75 = inv?.base.p75; const over = inv ? D.units.filter((u) => u.age > inv.base.p75).length : 0;
  const capital = sum(D.units.map((u) => (u.cost || 0) + (u.repairs || 0)));
  const prevTrend = trend.length > 1 ? trend[trend.length - 2] : null; const curTrend = trend[trend.length - 1];
  const rep = ev.replay || ev.delivered;
  const agingModels = inv ? [...inv.models.values()].filter((m) => m.units >= 2 || m.oldest > inv.base.p75).sort((a, b) => b.medianAge - a.medianAge).slice(0, 8) : [];

  return (
    <>
      <div className="row between" style={{ alignItems: 'flex-end' }}>
        <div className="stack" style={{ gap: 4 }}>
          <div className="eyebrow">{bundle.dealer.auction} · buyer scout</div>
          <h1>{bundle.dealer.name}</h1>
          <p className="ink2">{week ? <>Latest auction {fmtDay(week.auction)} (week {week.week}), scored with {week.version}. </> : 'No auction week yet. '}
            {D.history.length ? <>{fmtInt(D.history.length)} purchases on file from {fmtDate(D.dates[0])} to {fmtDate(D.dates[D.dates.length - 1], true)}.</> : null}</p>
        </div>
        <div className="row">
          <button className="btn" onClick={() => ctx.askAI('Give me a briefing for the next auction: what changed since last week, what to look at first, and what to avoid.')}><Icon name="spark" />Ask for a briefing</button>
          <button className="btn primary" onClick={() => go('week', { upload: true })}><Icon name="upload" />Start next auction week</button>
        </div>
      </div>

      {week && <WeekCycle week={week} ctx={ctx} />}

      <div className="stats">
        {inv && <Stat label="Cars in stock" value={fmtInt(inv.base.total)} spark={<Spark values={trend.map((x) => x.units)} />} detail={prevTrend ? `${curTrend.units - prevTrend.units >= 0 ? '+' : ''}${curTrend.units - prevTrend.units} since ${fmtDate(prevTrend.date)} · ${D.latest.excluded} duplicate records excluded` : `${D.latest.excluded} duplicate records excluded`} />}
        {inv && <Stat label="Median days in stock" value={Math.round(inv.base.median)} unit="d" spark={<Spark values={trend.map((x) => x.median)} color="var(--s2)" />} detail={`p25 ${Math.round(inv.base.p25)}d · p75 ${Math.round(p75)}d · oldest ${inv.base.max}d`} />}
        {inv && <Stat label="Past the p75 age line" value={fmtInt(over)} unit={`/ ${inv.base.total}`} detail={masked ? 'Capital in these units hidden in presentation mode' : capital ? `${fmtMoneyK(capital)} known cost basis across the lot` : 'Units older than three quarters of the lot'} />}
        {ev.buys > 0 && <Stat label="Buys from known sellers" value={pct(ev.knownSeller / ev.buys)} detail={`${ev.knownSeller} of ${ev.buys} graded buys came from sellers already in the history`} tone="delta-good" />}
        {ev.onList > 0 && <Stat label="Attention set capture" value={pct(rep.attention / ev.onList)} detail={`A–C held ${rep.attention} of ${ev.onList} on-list buys while flagging ${pct(rep.attentionSize / ev.rows, 1)} of ${fmtInt(ev.rows)} cars`} />}
        {ev.savedListed > 0 && <Stat label="Saved cars bought" value={pct(ev.savedBought / ev.savedListed, 1)} detail={`${ev.savedBought} of ${ev.savedListed} Saved vs ${pct(ev.unsavedRate, 1)} of unsaved cars`} />}
      </div>

      {inv && (
        <div className="grid g-7-5">
          <Card title="Inventory age profile" sub={`${inv.base.total} cars by days in stock, colored by buyer. Lot median ${Math.round(inv.base.median)}d, aging line ${Math.round(inv.agingLine)}d (1.5× median).`} actions={<button className="btn ghost sm" onClick={() => go('inventory')}>Inventory →</button>}>
            <AgeHistogram units={D.units} inv={inv} />
          </Card>
          <Card title="Where the lot is concentrated" sub="Box size is units in stock; darker means older stock.">
            <ConcentrationTreemap inv={inv} height={270} />
          </Card>
        </div>
      )}

      <div className="grid g-7-5">
        {ev.onList > 0 ? (
          <Card title="How well the scout finds what the dealer buys" sub={`${ev.auctions} graded auctions · ${fmtInt(ev.rows)} cars · ${ev.buys} actual buys (${ev.onList} were in the run-list file). Vertical axis: share of those buys found. Steeper and higher is better.`} actions={<button className="btn ghost sm" onClick={() => go('evaluation')}>Evaluation →</button>}>
            <CaptureChart summary={ev} height={270} />
          </Card>
        ) : (
          <Card title="How well the scout finds what the dealer buys" sub="Grading starts after the first post-auction purchase file."><div className="empty">Upload the actual purchases after your first auction to see the capture curve.</div></Card>
        )}
        <Card title="What the scout is noticing" sub="Computed from today's data, plus findings from the weekly backtests." actions={<button className="btn ghost sm" onClick={() => ctx.askAI('Look at the current data and tell me the three most important things you notice that are not already in the findings list.')}><Icon name="spark" />Find more</button>}>
          <FindingsFeed items={insights} max={6} />
        </Card>
      </div>

      <div className="grid g-5-7">
        <Card title="How the method changed" sub="Each version came from dealer feedback or a graded week." actions={<button className="btn ghost sm" onClick={() => go('method')}>Method →</button>}>
          {(bundle.knowledge?.versions || []).length ? <MiniTimeline versions={bundle.knowledge.versions} proposals={bundle.knowledge.proposals || []} /> : <div className="empty">This dealership runs on the standard method (v2.3). Changes will be logged here.</div>}
        </Card>
        <div className="grid">
          {D.history.length > 0 && <Card title="Purchases per auction" sub="Most buying comes from sellers the dealer already knows."><PurchasesChart history={D.history} /></Card>}
          {inv && (
            <Card title="Aging watch" sub="Model lines with 2+ units or a unit past p75, oldest median first." actions={<button className="btn ghost sm" onClick={() => go('inventory')}>All models →</button>}>
              <Table maxHeight={300} rows={agingModels} columns={[
                { key: 'base', label: 'Model', render: (m) => <b>{titleCase(m.mk)} {m.base}</b> },
                { key: 'units', label: 'Units', align: 'r' },
                { key: 'medianAge', label: 'Median age', align: 'r', render: (m) => `${Math.round(m.medianAge)}d` },
                { key: 'oldest', label: 'Oldest', align: 'r', render: (m) => `${m.oldest}d` },
                { key: 'hist', label: 'Past buys', align: 'r', sort: (m) => D.prof?.prof.get(m.key)?.purchases || 0, render: (m) => D.prof?.prof.get(m.key)?.purchases || 0 },
                { key: 'concern', label: 'Concern', render: (m) => <Pressure p={m.concern} /> },
              ]} />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function EmptyAccount({ ctx }) {
  return (
    <Card title="Set up this dealership" sub="Upload the current inventory report and any purchase history to build the buying profile.">
      <div className="empty"><button className="btn primary" onClick={() => ctx.go('data')}><Icon name="upload" />Upload files</button></div>
    </Card>
  );
}

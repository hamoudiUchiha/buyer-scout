import { ENGINE_VERSION } from './engine.js';
import React, { useMemo, useState } from 'react';
import { Card, Stat, Icon, Tier, Table, Tabs } from './ui.jsx';
import { Chart, axisStyle, tooltipStyle } from './charts.jsx';
import { CaptureChart } from './overview.jsx';
import { fmtInt, fmtDate, pct, titleCase, median } from './util.js';

const TI = ['A', 'B', 'C', 'D'];
const drop = (t, k) => TI[Math.min(3, TI.indexOf(t) + k)];

function TierRateChart({ summary }) {
  const opt = useMemo(() => (t) => {
    const d = summary.delivered.byTier; const r = summary.replay?.byTier;
    const tiers = ['B', 'C', 'D'].filter((x) => d.find((y) => y.tier === x)?.rows || r?.find((y) => y.tier === x)?.rows);
    const val = (arr, x) => { const o = arr.find((y) => y.tier === x); return o ? +(o.rate * 100).toFixed(2) : 0; };
    const lbl = (arr, x) => { const o = arr.find((y) => y.tier === x); return o ? `${o.bought} of ${fmtInt(o.rows)}` : ''; };
    const series = [{ name: 'As delivered', type: 'bar', data: tiers.map((x) => ({ value: val(d, x), lbl: lbl(d, x) })), itemStyle: { color: t.s[1], borderRadius: [4, 4, 0, 0] }, barGap: '12%', label: { show: true, position: 'top', color: t.ink2, fontSize: 11, formatter: (p) => (p.dataIndex === tiers.length - 1 ? '' : p.data.lbl) } }];
    if (r) series.unshift({ name: 'Current method (v2.3)', type: 'bar', data: tiers.map((x) => ({ value: val(r, x), lbl: lbl(r, x) })), itemStyle: { color: t.accent, borderRadius: [4, 4, 0, 0] }, label: { show: true, position: 'top', color: t.ink2, fontSize: 11, formatter: (p) => (p.dataIndex === tiers.length - 1 ? '' : p.data.lbl) } });
    return {
      grid: { left: 44, right: 10, top: 40, bottom: 28 }, legend: { top: 0, left: 0, textStyle: { color: t.ink2, fontSize: 11 }, itemWidth: 10, itemHeight: 10, icon: 'roundRect' },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, ...tooltipStyle(t), formatter: (ps) => `${ps[0].axisValue}<br>` + ps.map((p) => `${p.marker}${p.seriesName}: ${p.value}% (${p.data.lbl})`).join('<br>') },
      xAxis: { ...axisStyle(t), type: 'category', data: tiers.map((x) => `Priority ${x}`) },
      yAxis: { ...axisStyle(t), type: 'value', axisLabel: { formatter: '{value}%', color: t.ink3, fontSize: 11 } },
      series,
    };
  }, [summary]);
  return <Chart option={opt} height={280} ariaLabel="Share of cars bought by priority tier" />;
}

function BuyStrip({ weeks, mode }) {
  const opt = useMemo(() => (t) => {
    const cats = weeks.map((w) => `${fmtDate(w.auction)} (${w.version})`);
    const pts = [];
    weeks.forEach((w, wi) => w.purchases.forEach((p) => {
      const s = mode === 'replay' ? (p.replay && !p.replay.scoredAfterwards ? p.replay : null) : p.delivered;
      if (!s || s.pctRank === null || s.pctRank === undefined) return;
      pts.push({ value: [s.pctRank * 100, wi], vin: p.vin, tier: s.tier, rs: s.onRunSheet, name: `${p.year} ${titleCase(p.make)} ${p.base}`, fit: s.fit });
    }));
    const byTier = (tier) => pts.filter((p) => p.tier === tier);
    return {
      grid: { left: 110, right: 16, top: 34, bottom: 40 },
      legend: { top: 0, left: 0, textStyle: { color: t.ink2, fontSize: 11 }, itemWidth: 10, itemHeight: 10 },
      tooltip: { ...tooltipStyle(t), formatter: (p) => `<b>${p.data.name}</b><br/>Priority ${p.data.tier} · fit ${p.data.fit ?? '—'}<br/>Ranked in the top ${Math.max(1, Math.round(p.data.value[0]))}% of the list${p.data.rs ? '<br/>On the run sheet' : ''}` },
      xAxis: { ...axisStyle(t), type: 'value', min: 0, max: 100, name: 'Position in the run list by Dealer Fit (0% = top)', nameLocation: 'middle', nameGap: 26, axisLabel: { formatter: '{value}%', color: t.ink3, fontSize: 11 } },
      yAxis: { ...axisStyle(t), type: 'category', data: cats, splitLine: { show: true, lineStyle: { color: t.grid } } },
      series: TI.map((tier) => ({ name: `Bought, priority ${tier}`, type: 'scatter', data: byTier(tier).map((p) => ({ ...p, value: [p.value[0], p.value[1] + jit(p.vin || String(p.value[0])) * 0.3] })), symbol: (v, p) => (p.data.rs ? 'diamond' : 'circle'), symbolSize: (v, p) => (p.data.rs ? 15 : 11), itemStyle: { color: t.tier[tier], borderColor: t.panel, borderWidth: 2 } })).filter((s) => s.data.length),
    };
  }, [weeks, mode]);
  return <Chart option={opt} height={90 + weeks.length * 46} ariaLabel="Where each bought car ranked in its run list" />;
}

const jit = (k) => { let h = 2166136261; for (const c of String(k)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000 - 0.5; };

export default function Evaluation({ ctx }) {
  const { D, bundle } = ctx;
  const cc = false; // notes written for the private partner-dealership build
  const ev = D.evaluation; const s = ev.summary;
  const [mode, setMode] = useState(s.replay ? 'replay' : 'delivered');
  if (!s.auctions) return (
    <Card title="Evaluation" sub="The scout grades itself every week against the dealer's actual purchases."><div className="empty">No graded auctions yet. After an auction, upload the purchase file on the Auction week page.</div></Card>
  );
  const R = s.replay; const Dl = s.delivered;
  const agingWhatIf = ev.graded.flatMap((w) => w.purchases).filter((p) => p.replay?.aging && p.replay.tierBeforeAging).map((p) => ({ from: p.replay.tier, to: drop(p.replay.tierBeforeAging, 1) }));
  const lifted = agingWhatIf.filter((x) => TI.indexOf(x.to) < TI.indexOf(x.from)).length;
  const medRank = (arr) => { const m = median(arr); return m === null ? '—' : `top ${Math.max(1, Math.round(m * 100))}%`; };
  return (
    <>
      <div className="stack" style={{ gap: 4 }}>
        <div className="eyebrow">Evaluation</div>
        <h1>Does the scout find the cars the dealer actually buys?</h1>
        <p className="ink2" style={{ maxWidth: 820 }}>Every week the scout ranks the whole run list before the sale. After the sale the dealer uploads what they really bought, and the scout grades its own list against it. Ground truth is the auction's purchase file, so nothing here is self-reported.</p>
      </div>

      <Card title="Test data" sub={`${s.auctions} graded auctions · ${fmtInt(s.rows)} run-list cars · ${s.buys} actual purchases (${s.onList} were in the run-list file). History grows every week as purchase files arrive.`}>
        <Table maxHeight={320} rows={ev.perWeek} columns={[
          { key: 'auction', label: 'Auction', render: (w) => <b>{fmtDate(w.auction, true)}</b> },
          { key: 'version', label: 'Method used', render: (w) => <span className="mono">{w.version}</span> },
          { key: 'runListRows', label: 'Run-list cars', align: 'r', render: (w) => fmtInt(w.runListRows) },
          { key: 'buys', label: 'Actual buys', align: 'r' },
          { key: 'onList', label: 'In the file', align: 'r', render: (w) => <span className={w.onList < w.buys ? 'chip warn' : ''}>{w.onList} of {w.buys}</span> },
          { key: 'att', label: 'A–C, delivered → now', align: 'r', render: (w) => <span className="num">{w.delivered.attention} → <b>{w.replay ? w.replay.attention : '—'}</b></span> },
          { key: 'rs', label: 'Run sheet, delivered → now', align: 'r', render: (w) => <span className="num">{w.delivered.runSheet} → <b>{w.replay ? w.replay.runSheet : '—'}</b></span> },
          { key: 'ks', label: 'Known sellers', align: 'r', render: (w) => `${w.knownSeller} of ${w.buys}` },
        ]} />
      </Card>

      <div className="stats">
        <Stat label="Attention set capture (A–C)" value={`${R ? R.attention : Dl.attention}/${s.onList}`} detail={`${pct((R || Dl).attention / s.onList)} of on-list buys while flagging ${pct((R || Dl).attentionSize / s.rows, 1)} of cars. As delivered: ${Dl.attention}/${s.onList}.`} />
        <Stat label="Run sheet capture" value={`${R ? R.runSheet : Dl.runSheet}/${s.onList}`} detail={`${pct((R || Dl).runSheet / s.onList)} of on-list buys on a sheet of ${pct((R || Dl).runSheetSize / s.rows, 1)} of the list. As delivered: ${Dl.runSheet}/${s.onList}.`} />
        <Stat label="Lift over the rest of the list" value={(R || Dl).lift.lift ? `${(R || Dl).lift.lift.toFixed(1)}×` : '—'} detail={`A–C cars bought at ${pct((R || Dl).lift.attentionRate, 1)}, D cars at ${pct((R || Dl).lift.dRate, 2)}`} />
        <Stat label="Typical rank of a bought car" value={medRank((R || Dl).pct)} detail={`Median position in the run list by Dealer Fit. As delivered: ${medRank(Dl.pct)}.`} />
        <Stat label="Buys from known sellers" value={pct(s.knownSeller / s.buys)} detail={`${s.knownSeller} of ${s.buys}.${cc ? " The owner's estimate was 80–85%." : ' Sellers the dealer had bought from before.'}`} />
        <Stat label="Bought despite aging warning" value={`${R ? R.aging : Dl.aging}`} detail={`of ${s.buys} buys (as delivered: ${Dl.aging})${cc ? '. The main false alarm left.' : '.'}`} />
      </div>

      <div className="grid g-7-5">
        <Card title="Capture curve" sub="Review the run list from the best Dealer Fit down: how many of the dealer's real buys have you seen? The dashed line is a random order.">
          <CaptureChart summary={s} height={320} />
        </Card>
        <Card title="Buy rate by priority" sub="Share of cars in each tier that the dealer bought, all graded auctions pooled. Labels show bought of listed; hover for D.">
          <TierRateChart summary={s} />
          {cc && <p className="muted" style={{ fontSize: 12.5 }}>B is not yet beating C. The split that works is A–C against D, which is why the run sheet combines B with the best C cars.</p>}
        </Card>
      </div>

      <Card title="Where every bought car ranked" sub="One mark per purchase in the run-list file. Diamonds were on the run sheet." actions={s.replay && <Tabs tabs={[{ id: 'replay', label: 'Current method' }, { id: 'delivered', label: 'As delivered' }]} value={mode} onChange={setMode} />}>
        <BuyStrip weeks={ev.graded} mode={mode} />
      </Card>

      <div className="grid g2">
        <Card title="What changed because of the evaluation" sub="Each graded week fed a written change, approved by a person before it ran.">
          <div className="stack" style={{ gap: 12 }}>
            {(bundle.knowledge?.versions || []).filter((v) => v.evidence).map((v) => (
              <div key={v.v} className="stack" style={{ gap: 4, paddingBottom: 10, borderBottom: '1px solid var(--line)' }}>
                <div className="row"><span className="chip accent mono">{v.v}</span><b>{v.label}</b><span className="muted" style={{ fontSize: 12 }}>{v.evidence}</span></div>
                <div className="ink2" style={{ fontSize: 13 }}><b>Saw:</b> {v.trigger}</div>
                <div className="ink2" style={{ fontSize: 13 }}><b>Changed:</b> {v.change}</div>
                <div className="ink2" style={{ fontSize: 13 }}><b>Result:</b> {v.effect}</div>
              </div>
            ))}
            {!(bundle.knowledge?.versions || []).some((v) => v.evidence) && <div className="empty">This dealership started on {ENGINE_VERSION}. When a graded week shows a pattern, the scout writes a proposal on the Method page; once someone approves it, the change and its evidence are recorded here.</div>}
          </div>
        </Card>
        <div className="grid">
          <Card title="Proposed next, waiting on a person" sub="The scout proposes; the owner approves. Nothing below is applied yet.">
            {(bundle.knowledge?.proposals || []).map((p) => (
              <div key={p.id} className="finding medium"><div className="stripe" /><div><h4>{p.title}</h4><p>{p.evidence}</p>
                {p.id === 'aging-one-tier' && agingWhatIf.length > 0 && <p><span className="hl">Simulated on the graded weeks: {lifted} of {agingWhatIf.length} aging-warned buys would move up a tier.</span></p>}
                <p className="muted" style={{ fontSize: 12 }}>{p.status}</p></div></div>
            ))}
            {!(bundle.knowledge?.proposals || []).length && <div className="empty">No proposals yet.</div>}
          </Card>
          <Card title="How we know the numbers are right">
            <ul className="ink2" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6, fontSize: 13 }}>
              {(bundle.knowledge?.verification || ['Ground truth is the auction\'s own purchase file, matched to the run list by full VIN.', '"As delivered" uses the exact list each week shipped. "Current method" replays the same run list with today\'s rules and only the history known before that sale.', 'Buys missing from the run-list file are reported separately and never counted as hits or misses.']).map((v, i) => <li key={i}>{v}</li>)}
            </ul>
          </Card>
        </div>
      </div>

      <Card title="Limits of this evaluation">
        <ul className="ink2" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6, fontSize: 13 }}>
          <li>{s.buys} purchases over {s.auctions} auctions is a small sample; one light week moves the rates a lot.</li>
          <li>Saved is the buyers' own pre-sale signal on the auction site. It explains much of the run-sheet gain, which is the point of a human-in-the-loop design but means part of the lift is human judgment.</li>
          <li>No sold-vehicle data yet, so the scout cannot say whether a purchase was a good one, only whether it matched how the dealer buys.</li>
          {cc && <li>The "current method" replay helps v2.3 because its changes were designed after seeing those weeks. Fresh weeks from now on are the real test.</li>}
        </ul>
      </Card>
    </>
  );
}

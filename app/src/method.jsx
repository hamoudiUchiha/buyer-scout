import React, { useState, useMemo } from 'react';
import { Card, Icon, Table, Dropzone, Stat } from './ui.jsx';
import { FindingsFeed } from './overview.jsx';
import { FileList, readFiles } from './week.jsx';
import { Chart, axisStyle, tooltipStyle } from './charts.jsx';
import { fmtDate, fmtInt, daysBetween, plural } from './util.js';

const WEIGHTS = [['Seller / source fit', 30, 'Relationship depth (purchases and dates, up to 20), recency (4), same model from the same seller (6).'], ['Model history', 30, 'Repeat purchases across separate auction dates count most. Capped at 60 total fit for a model bought once, 75 for twice.'], ['Year fit', 15, 'Inside the years the dealer has bought for this model.'], ['Mileage fit', 15, 'Close to the dealer\'s median mileage for this model.'], ['Recency', 10, 'How recently this model was bought.']];

export function Method({ ctx }) {
  const { bundle } = ctx;
  const K = bundle.knowledge || {};
  const decisions = bundle.decisions || {};
  return (
    <>
      <div className="stack" style={{ gap: 4 }}><div className="eyebrow">Method and findings</div><h1>How the scout decides, and how it learned</h1>
        <p className="ink2" style={{ maxWidth: 820 }}>The scout never buys anything. It ranks the run list, explains each pick, and proposes changes to its own rules when the weekly grading shows a pattern. A person approves every change before it runs.</p></div>
      <div className="grid g-5-7">
        <Card title="Dealer Fit, 0 to 100" sub="Inventory pressure is scored separately and lowers the priority, not the fit.">
          <div className="stack" style={{ gap: 10 }}>
            {WEIGHTS.map(([l, w, d]) => (
              <div key={l} className="stack" style={{ gap: 3 }}>
                <div className="row between"><b>{l}</b><span className="mono">{w} pts</span></div>
                <div className="bar-track" style={{ height: 8 }}><div className="bar-fill" style={{ width: `${(w / 30) * 100}%` }} /></div>
                <div className="muted" style={{ fontSize: 12.5 }}>{d}</div>
              </div>
            ))}
            <div className="divider" />
            <div className="ink2" style={{ fontSize: 13, display: 'grid', gap: 6 }}>
              <div><b>A</b> fit 75+, 3+ buys on 3+ dates, PREFERRED seller, low inventory pressure. <b>B</b> fit 62+. <b>C</b> fit 45+. A and B also need the car's year and mileage to resemble past buys.</div>
              <div><b>Aging warning</b> (2+ units whose median age is over 1.5× the lot median, or one unit past p75) drops two tiers. <b>High pressure</b> drops one. At most 2–3 A/B per model.</div>
              <div><b>Saved</b> cars always go on the run sheet. <b>Condition</b> flags (low grade, engine, frame, flood…) drop a tier and ask for review.</div>
            </div>
          </div>
        </Card>
        <Card title="Version history" sub="What the scout saw, what changed, and what it did.">
          {(K.versions || []).length ? (
            <div className="timeline">
              {[...K.versions].reverse().map((v) => (
                <div key={v.v} className={`tl-item ${v.status === 'current' ? 'current' : ''}`}>
                  <div className="tl-date"><div className="mono" style={{ fontWeight: 600 }}>{v.v}</div><div className="muted" style={{ fontSize: 11.5 }}>{fmtDate(v.date, true)}</div></div>
                  <div className="tl-rail"><div className="tl-node" /></div>
                  <div className="tl-body">
                    <div className="row"><b>{v.label}</b>{v.status === 'current' && <span className="chip accent">In use</span>}</div>
                    <dl className="tl-kv"><dt>Saw</dt><dd>{v.trigger}</dd><dt>Changed</dt><dd>{v.change}</dd><dt>Result</dt><dd>{v.effect}</dd></dl>
                  </div>
                </div>
              ))}
            </div>
          ) : <div className="empty">This dealership started on v2.3. Changes will be logged here as the weekly grading finds patterns.</div>}
        </Card>
      </div>
      <Card title="Proposals waiting for a decision" sub="Human in the loop: the scout shows the evidence; the owner decides. Approved changes are recorded and applied from the next auction week.">
        {(K.proposals || []).map((p) => {
          const d = decisions[p.id];
          return (
            <div key={p.id} className="finding medium">
              <div className="stripe" />
              <div className="row between" style={{ alignItems: 'flex-start' }}>
                <div style={{ minWidth: 0, flex: 1 }}><h4>{p.title}</h4><p>{p.evidence}</p><p className="muted" style={{ fontSize: 12 }}>{d ? `${d.status === 'approved' ? 'Approved' : 'Declined'} ${fmtDate(d.at.slice(0, 10), true)} in this app. The weekly report thread applies it.` : p.status}</p></div>
                <div className="row">
                  {!d && <><button className="btn sm" disabled={ctx.readOnly} onClick={() => ctx.actions.decide(p.id, 'declined')}>Decline</button><button className="btn sm primary" disabled={ctx.readOnly} onClick={() => ctx.actions.decide(p.id, 'approved')}>Approve</button></>}
                  {d && <button className="btn sm ghost" disabled={ctx.readOnly} onClick={() => ctx.actions.decide(p.id, null)}>Undo</button>}
                </div>
              </div>
            </div>
          );
        })}
        {!(K.proposals || []).length && <div className="empty">No proposals yet.</div>}
      </Card>
      <div className="grid g2">
        <Card title="Findings log" sub="From the weekly backtests, newest first."><FindingsFeed items={K.findings || []} max={20} /></Card>
        <Card title="Open questions for the dealer">
          {(K.openQuestions || []).length ? <ul className="ink2" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 8 }}>{K.openQuestions.map((q, i) => <li key={i}>{q}</li>)}</ul> : <div className="empty">None.</div>}
        </Card>
      </div>
    </>
  );
}

function CoverageChart({ D }) {
  const opt = useMemo(() => (t) => {
    if (!D.dates.length) return {};
    const start = D.dates[0]; const end = [...D.dates, ...D.weeks.map((w) => w.auction)].sort().pop();
    const weeks = []; for (let d = start; d <= end; d = new Date(Date.parse(d) + 7 * 86400000).toISOString().slice(0, 10)) weeks.push(d);
    const has = new Set(D.dates); const sc = new Set(D.weeks.map((w) => w.auction)); const gr = new Set(D.weeks.filter((w) => w.purchases?.length).map((w) => w.auction));
    const rows = ['Purchase file', 'Run list scored', 'Graded'];
    const data = [];
    weeks.forEach((w, i) => { if (has.has(w)) data.push([i, 0, 1]); if (sc.has(w)) data.push([i, 1, 1]); if (gr.has(w)) data.push([i, 2, 1]); });
    return {
      grid: { left: 104, right: 10, top: 8, bottom: 40 }, tooltip: { ...tooltipStyle(t), formatter: (p) => `${rows[p.data[1]]}: ${fmtDate(weeks[p.data[0]], true)}` },
      xAxis: { ...axisStyle(t), type: 'category', data: weeks.map((w) => fmtDate(w)), axisLabel: { color: t.ink3, fontSize: 10.5, rotate: 45 } },
      yAxis: { ...axisStyle(t), type: 'category', data: rows, inverse: true },
      series: [{ type: 'scatter', symbol: 'roundRect', symbolSize: [14, 14], data, itemStyle: { color: (p) => [t.s[0], t.s[2], t.bought][p.data[1]] } }],
    };
  }, [D]);
  return <Chart option={opt} height={170} ariaLabel="Data coverage by week" />;
}

export function Data({ ctx }) {
  const { D, bundle } = ctx;
  const [files, setFiles] = useState([]); const [busy, setBusy] = useState(false);
  const gaps = []; for (let i = 1; i < D.dates.length; i++) if (daysBetween(D.dates[i - 1], D.dates[i]) > 7) gaps.push(`${fmtDate(D.dates[i - 1])} → ${fmtDate(D.dates[i])}`);
  const log = [
    ...D.snapshots.map((s) => ({ at: s.date, kind: 'Inventory report', file: s.file, rows: s.rows, note: `${s.units.length} cars after excluding ${s.excluded} duplicate records` })),
    ...D.weeks.map((w) => ({ at: w.auction, kind: 'Run list', file: w.files?.runlist?.name || `run list ${w.auction}`, rows: w.runListRows, note: `Scored with ${w.version}` })),
    ...D.weeks.filter((w) => w.purchases?.length).map((w) => ({ at: w.auction, kind: 'Purchase file', file: w.files?.purchases?.name || `purchases ${w.auction}`, rows: w.purchases.length, note: `${w.purchases.filter((p) => p.onList).length} matched to the run list` })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1));
  const go = async () => { setBusy(true); try { await ctx.actions.addData(files); setFiles([]); } finally { setBusy(false); } };
  return (
    <>
      <div className="stack" style={{ gap: 4 }}><div className="eyebrow">Data</div><h1>What the scout knows</h1>
        <p className="ink2">Everything is computed from files the dealer supplies: the auction's purchase history, the dealership's inventory report, and the auction's run list. No vehicle history, market values or sold data are invented.</p></div>
      <div className="stats">
        <Stat label="Purchases on file" value={fmtInt(D.history.length)} detail={D.dates.length ? `${D.dates.length} auction dates, ${fmtDate(D.dates[0])} – ${fmtDate(D.dates[D.dates.length - 1], true)}` : 'No purchase history yet'} />
        <Stat label="Inventory snapshots" value={D.snapshots.length} detail={D.latest ? `Latest ${fmtDate(D.latest.date, true)}` : '—'} />
        <Stat label="Auction weeks scored" value={D.weeks.length} detail={`${D.weeks.filter((w) => w.purchases?.length).length} graded against actual buys`} />
        <Stat label="Gaps in purchase files" value={gaps.length} detail={gaps.join(', ') || 'None'} />
      </div>
      {D.dates.length > 0 && <Card title="Coverage by week"><CoverageChart D={D} /></Card>}
      <Card title="Add files" sub="Drop more purchase history or a newer inventory report. Run lists go on the Auction week page.">
        {ctx.readOnly && <div className="banner warn"><Icon name="lock" />The demo dealership is read-only.</div>}
        <Dropzone onFiles={async (fs) => setFiles([...files, ...(await readFiles(fs, ctx.libs))])} label="Drop purchase history or an inventory report" hint="CSV, .xls or .xlsx" />
        {files.length > 0 && <FileList files={files} onRemove={(i) => setFiles(files.filter((_, j) => j !== i))} />}
        <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn primary" disabled={!files.some((f) => f.kind === 'inventory' || f.kind === 'purchases') || busy || ctx.readOnly} onClick={go}>{busy ? 'Adding…' : 'Add to this dealership'}</button></div>
      </Card>
      <Card title="Upload log">
        <Table rows={log} maxHeight={420} columns={[{ key: 'at', label: 'Date', render: (r) => fmtDate(r.at, true) }, { key: 'kind', label: 'File type' }, { key: 'file', label: 'File', render: (r) => <span className="mono">{r.file}</span> }, { key: 'rows', label: 'Rows', align: 'r', render: (r) => fmtInt(r.rows) }, { key: 'note', label: 'Result', nosort: true }]} />
      </Card>
      <Card title="Standing data rules">
        <ul className="ink2" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6, fontSize: 13 }}>
          <li>Stock numbers starting {(bundle.dealer.dupPrefixes || []).join(', ') || '(none set)'} are duplicate or internal records and are excluded from every count, age and exposure figure.</li>
          <li>Purchases are deduplicated by VIN when files overlap.</li>
          <li>Inventory age is current age on the lot, never "days to sell". A car missing from a newer report is "no longer present", not "sold".</li>
          <li>Asking-price spread (internet price minus cost and repairs) is not profit.</li>
        </ul>
      </Card>
    </>
  );
}

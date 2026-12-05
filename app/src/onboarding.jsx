import React, { useMemo, useState } from 'react';
import { Modal, Dropzone, Icon, Stat } from './ui.jsx';
import { FileList, readFiles } from './week.jsx';
import { onboard } from './store.js';
import { setBuyerCodes, getBuyerCodes } from './engine.js';
import { fmtInt, fmtDate, pct, plural } from './util.js';

const STEPS = ['Dealership', 'Starting files', 'Review'];
export const SAMPLE = {
  meta: { name: 'Riverside Auto Group', auctionDay: 'Wednesday', buyers: 'R, J', dupPrefixes: 'RRR' },
  inventory: 'sample/sample-inventory.csv', history: 'sample/sample-purchase-history.csv',
  runlist: 'sample/sample-run-list-2026-11-25.csv', purchases: 'sample/sample-purchases-2026-11-25.csv',
};
export async function sampleFile(path) {
  const r = await fetch('./' + path); if (!r.ok) throw new Error('Sample file missing');
  return new File([await r.blob()], path.split('/').pop(), { type: 'text/csv' });
}
const codes = (s) => String(s || '').split(/[\s,]+/).map((x) => x.replace(/-+$/, '').trim().toUpperCase()).filter(Boolean);

export default function AddDealership({ open, onClose, onCreate, libs }) {
  const [step, setStep] = useState(0);
  const [meta, setMeta] = useState({ name: '', auctionDay: 'Wednesday', buyers: '', dupPrefixes: '' });
  const [files, setFiles] = useState([]);
  const [sample, setSample] = useState(false);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const inv = files.find((f) => f.kind === 'inventory'); const hist = files.find((f) => f.kind === 'purchases');
  const set = (k) => (e) => setMeta({ ...meta, [k]: e.target.value });
  const reset = () => { setStep(0); setMeta({ name: '', auctionDay: 'Wednesday', buyers: '', dupPrefixes: '' }); setFiles([]); setSample(false); setErr(''); };
  const close = () => { reset(); onClose(); };

  const useSample = async () => {
    setBusy(true); setErr('');
    try {
      setMeta(SAMPLE.meta); setSample(true);
      const fs = await Promise.all([sampleFile(SAMPLE.inventory), sampleFile(SAMPLE.history)]);
      setFiles(await readFiles(fs, libs)); setStep(1);
    } catch (e) { setErr(String(e.message || e)); }
    setBusy(false);
  };

  const fullMeta = () => ({ name: meta.name.trim(), auction: 'Southern Auto Auction', auctionShort: 'SAA', auctionDay: meta.auctionDay, buyers: codes(meta.buyers).map((c) => ({ code: c, name: `Buyer ${c}` })), dupPrefixes: codes(meta.dupPrefixes), since: new Date().toISOString().slice(0, 10), sample });

  // live preview of what the account will start with
  const preview = useMemo(() => {
    if (step !== 2 || !inv) return null;
    const prev = getBuyerCodes();
    try {
      const m = fullMeta(); setBuyerCodes(m.buyers.map((b) => b.code));
      const o = onboard(m, { invRows: inv.rows, invFile: inv.name, histRows: hist?.rows || [], histFile: hist?.name });
      const h = o.bundle.history; const dates = [...new Set(h.map((x) => x.date))].sort();
      const bySeller = {}; for (const x of h) { (bySeller[x.seller] ||= new Set()).add(x.date); }
      const sellers = Object.keys(bySeller).length; const rec = h.filter((x) => bySeller[x.seller].size >= 2).length;
      const byModel = {}; for (const x of h) byModel[x.base] = (byModel[x.base] || 0) + 1;
      const top = Object.entries(byModel).sort((a, b) => b[1] - a[1]).slice(0, 6);
      const units = o.bundle.snapshots[0].units; const ages = units.map((u) => u.age).filter(Number.isFinite).sort((a, b) => a - b);
      return { o, h, dates, sellers, rec, top, units, medAge: ages.length ? ages[Math.floor(ages.length / 2)] : null, linked: h.filter((x) => x.buyer && x.buyer !== 'UNKNOWN').length, priced: h.filter((x) => Number.isFinite(x.price)).length };
    } catch (e) { return { error: String(e.message || e) }; } finally { setBuyerCodes(prev); }
  }, [step, inv, hist, meta, sample]); // eslint-disable-line react-hooks/exhaustive-deps

  const create = async () => {
    setBusy(true); setErr('');
    try { await onCreate(fullMeta(), { invRows: inv.rows, invFile: inv.name, histRows: hist?.rows || [], histFile: hist?.name }); reset(); }
    catch (e) { setErr(String(e.message || e)); }
    setBusy(false);
  };

  const canNext = step === 0 ? meta.name.trim().length > 1 : step === 1 ? !!inv : true;
  const footer = (
    <>
      {step > 0 && <button className="btn" onClick={() => setStep(step - 1)}>Back</button>}
      <span className="grow" />
      {step < 2 ? <button className="btn primary" disabled={!canNext || busy} onClick={() => setStep(step + 1)}>Continue</button>
        : <button className="btn primary" disabled={busy || !preview || preview.error} onClick={create}>{busy ? 'Creating…' : 'Create the account'}</button>}
    </>
  );

  return (
    <Modal open={open} onClose={close} title={['Add a dealership', 'Starting files', 'Here is what the scout learned'][step]} sub={['A fresh account learns from that dealer\'s own buying, not anyone else\'s.', 'Today\'s inventory report is required. Past purchases from the auction (with prices, if you have them) let the scout start ranking from day one.', 'Check this before creating the account. Nothing is shared with any other account.'][step]} step={step} steps={STEPS.length} footer={footer}>
      {step === 0 && (
        <>
          <div className="banner accent"><Icon name="info" /><div>Want to see it work first? <button className="btn sm" style={{ marginLeft: 6 }} onClick={useSample} disabled={busy}>Use a sample dealership</button><div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Riverside Auto Group is entirely made up: invented sellers, VINs, prices and stock numbers, in the same file formats as the real exports.</div></div></div>
          <label className="field">Dealership name<input className="input" value={meta.name} onChange={set('name')} placeholder="e.g. Hilltop Motors" autoFocus /></label>
          <div className="grid g2">
            <label className="field">Auction<select className="input" value="SAA" disabled><option value="SAA">Southern Auto Auction</option></select><span className="muted" style={{ fontWeight: 400, fontSize: 11.5 }}>Only SAA for now. Its run-list and purchase-file formats are built in.</span></label>
            <label className="field">Sale day<select className="input" value={meta.auctionDay} onChange={set('auctionDay')}>{['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map((d) => <option key={d}>{d}</option>)}</select></label>
          </div>
          <div className="grid g2">
            <label className="field">Buyer stock-number prefixes<input className="input" value={meta.buyers} onChange={set('buyers')} placeholder="e.g. A, M, C" /><span className="muted" style={{ fontWeight: 400, fontSize: 11.5 }}>Stock # starting "A-" belongs to Buyer A, and so on. Leave blank if you don't track buyers.</span></label>
            <label className="field">Duplicate or internal record prefixes<input className="input" value={meta.dupPrefixes} onChange={set('dupPrefixes')} placeholder="e.g. AAA, MMM" /><span className="muted" style={{ fontWeight: 400, fontSize: 11.5 }}>These rows are left out of every count, age and exposure figure.</span></label>
          </div>
        </>
      )}
      {step === 1 && (
        <>
          <Dropzone onFiles={async (fs) => { const r = await readFiles(fs, libs); setFiles((cur) => [...cur.filter((c) => !r.some((x) => x.kind === c.kind && x.kind !== 'unknown')), ...r]); }} label="Drop the inventory report and purchase history" hint="InventoryReport .xls/.xlsx and the auction's purchase history .csv. The scout recognizes each file by its columns." />
          {files.length > 0 && <FileList files={files} onRemove={(i) => setFiles(files.filter((_, j) => j !== i))} />}
          <div className="grid g2">
            <div className={`banner ${inv ? '' : 'warn'}`}><Icon name={inv ? 'check' : 'warn'} />{inv ? `Inventory: ${plural(inv.rows.length, 'row')}` : 'Inventory report needed'}</div>
            <div className="banner"><Icon name={hist ? 'check' : 'info'} />{hist ? `Purchase history: ${plural(hist.rows.length, 'row')}` : 'No purchase history yet (optional). The scout can only rank once it has some.'}</div>
          </div>
        </>
      )}
      {step === 2 && preview && (preview.error ? <div className="banner bad"><Icon name="warn" />{preview.error}</div> : (
        <>
          <div className="stats" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
            <Stat label="Cars in stock" value={fmtInt(preview.units.length)} detail={preview.o.excluded ? `${preview.o.excluded} duplicate records left out` : 'No duplicates found'} />
            <Stat label="Purchases on file" value={fmtInt(preview.h.length)} detail={preview.dates.length ? `${preview.dates.length} auction dates, ${fmtDate(preview.dates[0])} – ${fmtDate(preview.dates[preview.dates.length - 1], true)}` : 'Ranking starts after the first purchase file'} />
            <Stat label="Repeat-seller share" value={preview.h.length ? pct(preview.rec / preview.h.length) : '—'} detail={`${fmtInt(preview.sellers)} sellers; share of buys from sellers seen on 2+ dates`} />
            <Stat label="Median stock age" value={preview.medAge !== null ? `${preview.medAge}d` : '—'} detail="Current age on the lot" />
          </div>
          {preview.top.length > 0 && <div><div className="eyebrow" style={{ marginBottom: 6 }}>Most-bought models</div><div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{preview.top.map(([m, n]) => <span key={m} className="chip outline">{m} ×{n}</span>)}</div></div>}
          <div className="ink2" style={{ fontSize: 13, display: 'grid', gap: 6 }}>
            <div><Icon name="check" style={{ color: 'var(--good)', verticalAlign: '-3px' }} /> {preview.priced} of {preview.h.length} purchases have a price.</div>
            {codes(meta.buyers).length > 0 && <div><Icon name="check" style={{ color: 'var(--good)', verticalAlign: '-3px' }} /> {preview.linked} purchases linked to a buyer by VIN ({codes(meta.buyers).map((c) => `${c}-`).join(', ')}).</div>}
            {preview.o.unmapped.length > 0 && <div><Icon name="warn" style={{ color: 'var(--warn)', verticalAlign: '-3px' }} /> {preview.o.unmapped.length} model codes were not recognized and are kept as they are: {preview.o.unmapped.slice(0, 8).join(', ')}.</div>}
          </div>
          <div className="banner"><Icon name="lock" /><div>The account is stored in your own private space on claude.ai{sample ? '. Delete it anytime from the account menu.' : '. Next step: score this week\'s run list.'}</div></div>
        </>
      ))}
      {err && <div className="banner bad"><Icon name="warn" />{err}</div>}
    </Modal>
  );
}

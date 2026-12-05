import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { Icon, Toast } from './ui.jsx';
import Overview from './overview.jsx';
import Week from './week.jsx';
import Evaluation from './evaluation.jsx';
import { Inventory, Sellers, Buyers } from './inventory.jsx';
import { Method, Data } from './method.jsx';
import ChatPanel from './chat.jsx';
import AddDealership from './onboarding.jsx';
import { derive } from './metrics.js';
import { setBuyerCodes, prepHistory, linkBuyers, mergeHistory } from './engine.js';
import { normSeller } from './canon.js';
import {
  cap, loadDemo, saveBlob, loadBlob, loadAccountIndex, saveAccountIndex, applyOverlay,
  snapshotFromRows, buildWeek, closeWeek, onboard, storageWhere,
} from './store.js';
import { storage, titleCase, initials, avatarColor, fmtDate, fmtInt, todayISO, plural } from './util.js';

const libs = { Papa, XLSX };
// Public build: the default account is the SYNTHETIC demo dealership (demo.json, built from sample/*.csv).
const PAGES = [
  ['overview', 'Overview', 'overview'], ['week', 'Auction week', 'week'], ['eval', 'Evaluation', 'eval'],
  ['inventory', 'Inventory', 'inventory'], ['sellers', 'Sellers', 'sellers'], ['buyers', 'Buyers', 'buyers'],
  ['method', 'Method and learning', 'method'], ['data', 'Data', 'data'],
];

function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [page, q] = h.split('?');
  const params = {}; if (q) for (const [k, v] of new URLSearchParams(q)) params[k] = v;
  return { page: PAGES.some((p) => p[0] === page) ? page : 'overview', params };
}

export default function App() {
  const [route, setRoute] = useState(parseHash);
  const [theme, setTheme] = useState(() => storage('bs:theme') || 'auto');
  const [demo, setDemo] = useState(null);
  const [overlay, setOverlay] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [local, setLocal] = useState({}); // id -> bundle
  const [active, setActive] = useState(() => storage('bs:active') || 'demo');
  const [where, setWhere] = useState('browser');
  const [railOpen, setRailOpen] = useState(false);
  const [acctOpen, setAcctOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatReq, setChatReq] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [toast, setToast] = useState('');
  const toastT = useRef(null);
  const say = useCallback((m) => { setToast(m); clearTimeout(toastT.current); toastT.current = setTimeout(() => setToast(''), 3800); }, []);

  // ---------- boot ----------
  useEffect(() => {
    const on = () => setRoute(parseHash()); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    const r = document.documentElement; if (theme === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', theme); storage('bs:theme', theme);
  }, [theme]);
  useEffect(() => { storage('bs:active', active); }, [active]);
  useEffect(() => {
    loadDemo().then(setDemo).catch(() => setDemo(false));
    (async () => {
      setWhere(await storageWhere());
      const idx = await loadAccountIndex(); setAccounts(idx.accounts || []);
    })();
  }, []);
  useEffect(() => { // fetch a local account's data on first use
    if (active === 'demo' || local[active]) return;
    loadBlob('acct-' + active).then((b) => { if (b) setLocal((m) => ({ ...m, [active]: b })); else setActive('demo'); });
  }, [active, local]);

  const visibleAccounts = accounts;

  // ---------- the active account ----------
  const isCC = active === 'demo'; // the built-in demo dealership
  const bundle = useMemo(() => {
    if (!isCC) return local[active] || null;
    return demo || null;
  }, [isCC, active, local, demo]);
  const masked = false; // nothing to mask: the demo data is synthetic
  const readOnly = isCC;
  const D = useMemo(() => { if (!bundle) return null; setBuyerCodes((bundle.dealer?.buyers || []).map((b) => b.code)); return derive(bundle); }, [bundle]);
  if (bundle) setBuyerCodes((bundle.dealer?.buyers || []).map((b) => b.code)); // keep the engine on this account's buyers

  // ---------- persistence ----------
  const saveCC = async (fn) => { const next = fn(overlay || {}); setOverlay(next); await saveBlob('demo-overlay', next); };
  const saveLocal = async (b) => { setLocal((m) => ({ ...m, [b.dealer.id]: b })); await saveBlob('acct-' + b.dealer.id, b); };
  const update = async ({ week, snapshot, history, decisions, upload }) => {
    if (readOnly) throw new Error('The demo dealership is read-only. Add a dealership with the sample files to run a week yourself.');
    if (isCC) {
      await saveCC((ov) => ({
        ...ov,
        weeks: week ? [...(ov.weeks || []).filter((w) => w.auction !== week.auction), week] : ov.weeks,
        snapshots: snapshot ? [...(ov.snapshots || []).filter((s) => s.date !== snapshot.date), snapshot] : ov.snapshots,
        history: history ? [...(ov.history || []), ...history] : ov.history,
        decisions: decisions ? { ...(ov.decisions || {}), ...decisions } : ov.decisions,
        uploads: upload ? [...(ov.uploads || []), upload] : ov.uploads,
      }));
    } else {
      const b = { ...bundle };
      if (week) b.weeks = [...b.weeks.filter((w) => w.auction !== week.auction), week];
      if (snapshot) b.snapshots = [...b.snapshots.filter((s) => s.date !== snapshot.date), snapshot];
      if (history) b.history = [...b.history, ...history].sort((x, y) => (x.date < y.date ? -1 : 1));
      if (decisions) b.decisions = { ...(b.decisions || {}), ...decisions };
      if (upload) b.uploads = [...(b.uploads || []), upload];
      await saveLocal(b);
    }
  };

  const go = useCallback((page, params) => {
    const q = params ? '?' + new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== false).map(([k, v]) => [k, String(v)])).toString() : '';
    location.hash = `/${page}${q}`; setRailOpen(false); window.scrollTo({ top: 0 });
  }, []);

  const actions = {
    startWeek: async ({ auction, run, inv }) => {
      let b = bundle; let snapshot = null;
      if (inv) {
        const date = todayISO() < auction ? todayISO() : auction;
        snapshot = snapshotFromRows(inv.rows, date, inv.name, bundle.dealer.dupPrefixes || []).snapshot;
        b = { ...b, snapshots: [...b.snapshots.filter((s) => s.date !== date), snapshot] };
      }
      const week = buildWeek(b, { runRows: run.rows, runFile: run.name, auction, snapshot });
      await update({ week, snapshot, upload: { at: new Date().toISOString(), kind: 'runlist', file: run.name, rows: run.rows.length } });
      say(`Scored ${fmtInt(week.runListRows)} cars: ${week.tiers.A} A, ${week.tiers.B} B, ${week.tiers.C} C. Run sheet ${week.runSheetCount}.`);
      go('week', { auction });
      return week;
    },
    closeWeek: async (week, pf) => {
      const r = closeWeek(bundle, week, pf.rows, pf.name);
      await update({ week: r.week, history: r.historyAdded, upload: { at: new Date().toISOString(), kind: 'purchases', file: pf.name, rows: pf.rows.length } });
      const P = r.week.purchases; const hit = P.filter((p) => p.delivered?.onRunSheet).length;
      say(`Graded ${plural(P.length, 'buy')}: ${P.filter((p) => p.onList).length} were in the run list, ${hit} on the run sheet.`);
      return r;
    },
    decide: async (id, status) => {
      await update({ decisions: { [id]: status ? { status, at: new Date().toISOString() } : null } });
      say(status ? `Proposal ${status}. The weekly report applies it from the next auction.` : 'Decision undone.');
    },
    addData: async (files) => {
      let added = 0; let snaps = 0;
      for (const f of files) {
        if (f.kind === 'inventory') {
          const { snapshot } = snapshotFromRows(f.rows, todayISO(), f.name, bundle.dealer.dupPrefixes || []);
          await update({ snapshot, upload: { at: new Date().toISOString(), kind: 'inventory', file: f.name, rows: f.rows.length } }); snaps++;
        } else if (f.kind === 'purchases') {
          const ph = prepHistory(f.rows, [], 'Added on the Data page');
          const rows = ph.rows.map((h) => ({ ...h, price: Number.isFinite(h.price) ? h.price : null }));
          linkBuyers(rows, (D.latest?.units || []).map((u) => ({ ...u })), []);
          const m = mergeHistory(bundle.history, rows); added += m.added.length;
          await update({ history: m.added, upload: { at: new Date().toISOString(), kind: 'purchases', file: f.name, rows: f.rows.length } });
        }
      }
      say(`${snaps ? `${snaps} inventory report${snaps > 1 ? 's' : ''} added. ` : ''}${files.some((f) => f.kind === 'purchases') ? `${added} new purchases (duplicates by VIN skipped).` : ''}`);
    },
    download: async (name, text) => {
      const dl = await cap('downloads');
      if (dl) { try { await dl.save({ filename: name, data: text }); return; } catch (e) { if (e?.code === 'declined' || e?.code === 'cancelled') return; } }
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    },
  };

  const createAccount = async (meta, files) => {
    setBuyerCodes(meta.buyers.map((b) => b.code));
    const o = onboard(meta, files);
    const b = o.bundle; b.dealer = { ...b.dealer, sample: !!meta.sample };
    await saveBlob('acct-' + b.dealer.id, b);
    const idx = { accounts: [...accounts, { id: b.dealer.id, name: meta.name, sample: !!meta.sample, created: new Date().toISOString() }] };
    await saveAccountIndex(idx); setAccounts(idx.accounts);
    setLocal((m) => ({ ...m, [b.dealer.id]: b })); setActive(b.dealer.id); setAddOpen(false);
    say(`${meta.name} is set up: ${fmtInt(b.snapshots[0].units.length)} cars in stock, ${fmtInt(b.history.length)} purchases. Next, score a run list.`);
    go('week', { upload: 1 });
  };
  const deleteAccount = async (id) => {
    const idx = { accounts: accounts.filter((a) => a.id !== id) };
    await saveAccountIndex(idx); setAccounts(idx.accounts); await saveBlob('acct-' + id, null).catch(() => {});
    setLocal((m) => { const n = { ...m }; delete n[id]; return n; }); setActive('demo'); setAcctOpen(false); say('Account deleted.');
  };

  const names = bundle?.sellerNames || {};
  const sellerName = useCallback((k) => names[k] || names[normSeller(k)] || (/^Seller /.test(k) ? k : titleCase(String(k || '')).replace(/\bOf\b/g, 'of')), [names]);
  const askAI = useCallback((prompt) => { setChatOpen(true); setChatReq({ prompt, id: Date.now() }); }, []);

  // ---------- render ----------
  if (!bundle || !D) {
    return <div className="boot"><div className="brand-mark"><Icon name="car" /></div><div className="muted">{demo === false ? 'Could not load the app data.' : 'Loading the scout…'}</div></div>;
  }
  const ctx = {
    bundle, D, masked, readOnly, libs, sellerName, sellerDisplay: sellerName, go, askAI, actions,
    files: null, projectContext: '',
  };
  const page = route.page === 'buyers' && !(bundle.dealer?.buyers || []).length ? 'overview' : route.page;
  const title = PAGES.find((p) => p[0] === page)[1];
  const dealer = bundle.dealer;
  const P = {
    overview: <Overview ctx={ctx} />, week: <Week ctx={ctx} params={route.params} />, eval: <Evaluation ctx={ctx} />,
    inventory: <Inventory ctx={ctx} />, sellers: <Sellers ctx={ctx} />, buyers: <Buyers ctx={ctx} />, method: <Method ctx={ctx} />, data: <Data ctx={ctx} />,
  }[page];
  const counts = { week: D.weeks.length || null, eval: D.evaluation.graded.length || null, inventory: D.units.length || null };

  return (
    <div className={`shell ${chatOpen ? 'chat-open' : ''}`}>
      {railOpen && <div className="scrim rail-scrim" onClick={() => setRailOpen(false)} />}
      <nav className={`rail ${railOpen ? 'open' : ''}`} aria-label="Main">
        <div className="brand">
          <div className="brand-mark"><Icon name="car" size={18} /></div>
          <div><div className="brand-name">Buyer Scout</div><div className="brand-sub">Auction intelligence for used-car dealers</div></div>
        </div>
        <div className="acct-switch">
          <button className="acct-btn" onClick={() => setAcctOpen(!acctOpen)} aria-expanded={acctOpen}>
            <span className="avatar" style={{ background: avatarColor(dealer.name) }}>{initials(dealer.name)}</span>
            <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: 'block', fontWeight: 650, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{dealer.name}{dealer.sample ? ' (sample)' : ''}</span><span className="muted" style={{ fontSize: 11.5 }}>{dealer.auctionShort || 'SAA'} · {dealer.auctionDay || 'Wednesday'} sales</span></span>
            <Icon name="chevron" />
          </button>
          {acctOpen && (
            <div className="acct-menu" role="menu">
              <div className="eyebrow" style={{ padding: '4px 8px' }}>Dealerships</div>
              {[{ id: 'demo', name: demo?.dealer?.name || 'Demo dealership' }, ...visibleAccounts].map((a) => (
                <button key={a.id} className="acct-item" role="menuitem" aria-current={a.id === active} onClick={() => { setActive(a.id); setAcctOpen(false); go('overview'); }}>
                  <span className="avatar sm" style={{ background: avatarColor(a.name) }}>{initials(a.name)}</span>
                  <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: 'block', fontWeight: 600 }}>{a.name}</span><span className="muted" style={{ fontSize: 11.5 }}>{a.id === 'demo' ? 'Demo, synthetic data' : a.sample ? 'Sample, made-up data' : 'Added in the app'}</span></span>
                  {a.id === active && <Icon name="check" style={{ color: 'var(--accent)' }} />}
                </button>
              ))}
              <div className="divider" />
              <button className="acct-item" role="menuitem" onClick={() => { setAcctOpen(false); setAddOpen(true); setRailOpen(false); }}><span className="avatar sm ghost"><Icon name="plus" /></span><b>Add a dealership</b></button>
              {!isCC && <button className="acct-item danger" role="menuitem" onClick={() => deleteAccount(active)}><span className="avatar sm ghost"><Icon name="trash" /></span>Delete {dealer.name}</button>}
            </div>
          )}
        </div>
        <div className="nav">
          <div className="nav-sec eyebrow">Workspace</div>
          {PAGES.filter(([id]) => id !== 'buyers' || (dealer.buyers || []).length).map(([id, label, icon]) => (
            <button key={id} aria-current={page === id ? 'page' : undefined} onClick={() => go(id)}>
              <Icon name={icon} />{label}{counts[id] ? <span className="count">{counts[id]}</span> : null}
            </button>
          ))}
        </div>
        <div className="rail-foot">
          {isCC && (
            <div className="mode-card">
              <div className="row between"><span className="eyebrow">Demo dealership</span><span className="chip warn"><Icon name="eye" size={12} />Synthetic</span></div>
              <div className="mask-note">Every dealer, seller, VIN, stock number and price here is made up. Use "Add a dealership" with the files in sample/ to run a full week yourself.</div>
            </div>
          )}
          <div className="row between" style={{ padding: '0 4px' }}>
            <span className="muted" style={{ fontSize: 11.5 }}>Saved to {where === 'account' ? 'your claude.ai account' : 'this browser'}</span>
            <button className="btn ghost sm" onClick={() => setTheme(theme === 'auto' ? 'dark' : theme === 'dark' ? 'light' : 'auto')} title={`Theme: ${theme}`} aria-label={`Theme: ${theme}`}><Icon name="theme" /><span style={{ fontSize: 11.5 }}>{theme === 'auto' ? 'Auto' : theme === 'dark' ? 'Dark' : 'Light'}</span></button>
          </div>
        </div>
      </nav>
      <div className="main">
        <header className="topbar">
          <button className="btn ghost sm menu-btn" onClick={() => setRailOpen(true)} aria-label="Open menu"><Icon name="menu" /></button>
          <div className="crumbs">
            <span className="muted hide-sm">{dealer.name}</span><span className="muted hide-sm">/</span><h1>{title}</h1>
            {masked && <span className="chip warn hide-sm"><Icon name="eye" size={12} />Presentation · masked</span>}
            {dealer.sample && <span className="chip outline hide-sm">Sample data</span>}
          </div>
          {D.weeks[0] && <span className="muted hide-sm" style={{ fontSize: 12.5 }}>Latest week {fmtDate(D.weeks[0].auction, true)}</span>}
          <button className="btn primary sm" onClick={() => setChatOpen(!chatOpen)} aria-pressed={chatOpen}><Icon name="spark" /><span className="hide-xs">Ask the scout</span></button>
        </header>
        <main className="content" key={`${active}-${page}`}>{P}</main>
      </div>
      <ChatPanel open={chatOpen} onClose={() => setChatOpen(false)} ctx={ctx} request={chatReq} />
      <AddDealership open={addOpen} onClose={() => setAddOpen(false)} onCreate={createAccount} libs={libs} />
      <Toast msg={toast} />
    </div>
  );
}

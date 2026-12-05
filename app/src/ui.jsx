import React, { useState, useRef, useMemo, useEffect } from 'react';

const P = {
  overview: 'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z',
  week: 'M7 2v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2H7zm-2 8h14v10H5V10zm2 2v2h4v-2H7z',
  inventory: 'M4 7l8-4 8 4v10l-8 4-8-4V7zm8-1.8L6.5 7.9 12 10.6l5.5-2.7L12 5.2zM6 9.6v6.2l5 2.5v-6.2L6 9.6zm7 8.7l5-2.5V9.6l-5 2.5v6.2z',
  sellers: 'M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm0 2c-2.7 0-8 1.3-8 4v3h10v-3c0-1.2.5-2.2 1.3-3A11 11 0 0 0 8 13zm8 0c-.3 0-.7 0-1.1.1 1.2.9 2.1 2.1 2.1 3.9v3h7v-3c0-2.7-5.3-4-8-4z',
  buyers: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-3.3 0-10 1.7-10 5v1h20v-1c0-3.3-6.7-5-10-5z',
  eval: 'M3 3v18h18v-2H5V3H3zm4 12l4-5 3 3 5-7 1.6 1.2-6.4 9-3-3-2.6 3.3L7 15z',
  method: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z',
  data: 'M12 3C7 3 3 4.6 3 6.5v11C3 19.4 7 21 12 21s9-1.6 9-3.5v-11C21 4.6 17 3 12 3zm0 2c4.4 0 7 1.3 7 1.5S16.4 8 12 8 5 6.7 5 6.5 7.6 5 12 5zm7 12.5c0 .2-2.6 1.5-7 1.5s-7-1.3-7-1.5v-2.3c1.6.8 4.2 1.3 7 1.3s5.4-.5 7-1.3v2.3zm0-5c0 .2-2.6 1.5-7 1.5s-7-1.3-7-1.5V9.2c1.6.8 4.2 1.3 7 1.3s5.4-.5 7-1.3v3.3z',
  chat: 'M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8l-4 4V6a2 2 0 0 1 2-2zm3 6v2h2v-2H7zm4 0v2h2v-2h-2zm4 0v2h2v-2h-2z',
  upload: 'M5 20h14v-2H5v2zm7-16l-6 6h4v6h4v-6h4l-6-6z',
  plus: 'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5z',
  chevron: 'M7 10l5 5 5-5H7z',
  close: 'M6.4 5L5 6.4 10.6 12 5 17.6 6.4 19l5.6-5.6 5.6 5.6 1.4-1.4-5.6-5.6L19 6.4 17.6 5 12 10.6 6.4 5z',
  check: 'M9 16.2l-3.5-3.5L4 14.2l5 5 11-11-1.4-1.4L9 16.2z',
  warn: 'M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z',
  car: 'M5 11l1.5-4.5A2 2 0 0 1 8.4 5h7.2a2 2 0 0 1 1.9 1.5L19 11v7a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-1H8v1a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-7zm2.2-1h9.6l-1-3H8.2l-1 3zM7.5 15a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm9 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  menu: 'M3 6h18v2H3V6zm0 5h18v2H3v-2zm0 5h18v2H3v-2z',
  spark: 'M12 2l1.9 5.8L20 10l-6.1 2.2L12 18l-1.9-5.8L4 10l6.1-2.2L12 2zm7 12l.9 2.6L22.5 18l-2.6.9L19 21.5l-.9-2.6L15.5 18l2.6-.9L19 14z',
  download: 'M5 20h14v-2H5v2zM19 9h-4V3H9v6H5l7 7 7-7z',
  lock: 'M17 9V7A5 5 0 0 0 7 7v2H5v12h14V9h-2zm-8-2a3 3 0 0 1 6 0v2H9V7zm4 9.7V19h-2v-2.3a2 2 0 1 1 2 0z',
  eye: 'M12 5C6.5 5 2 12 2 12s4.5 7 10 7 10-7 10-7-4.5-7-10-7zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm0-6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  refresh: 'M17.65 6.35A7.95 7.95 0 0 0 12 4a8 8 0 1 0 7.73 10h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z', info: 'M11 7h2v2h-2V7zm0 4h2v6h-2v-6zm1-9a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', gear: 'M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.3 7.3 0 0 0-1.7-1L15 3h-4l-.4 2.9a7.3 7.3 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1c.5.4 1.1.7 1.7 1L11 21h4l.4-2.9c.6-.3 1.2-.6 1.7-1l2.5 1 2-3.5-2.2-1.6zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z', trash: 'M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z', building: 'M3 21V7l6-4 6 4v2h6v12H3zm2-2h4v-3h2v3h2V8l-4-2.7L5 8v11zm10 0h4v-8h-4v8zM7 9h2v2H7V9zm0 4h2v2H7v-2zm4-4h2v2h-2V9zm0 4h2v2h-2v-2z',
  stop: 'M6 6h12v12H6z', send: 'M3 20l18-8L3 4v6l12 2-12 2v6z', theme: 'M12 3a9 9 0 1 0 9 9c0-.5 0-1-.1-1.4A5.5 5.5 0 0 1 13.4 3.1 9 9 0 0 0 12 3z',
};
export function Icon({ name, size = 16, style }) {
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={style}><path d={P[name] || P.method} /></svg>;
}

export const Tier = ({ t, title }) => <span className={`tier ${t}`} title={title || `Priority ${t}`}>{t}</span>;
export const Lane = ({ lane, lot }) => <span className="lane"><span className="muted">L</span><b>{lane ?? '—'}</b><span className="muted">·</span><b>{lot ?? '—'}</b></span>;
export function SellerClass({ c }) {
  if (!c) return <span className="muted">—</span>;
  const k = c === 'PREFERRED' ? 'good' : c === 'FAMILIAR' ? 'accent' : 'outline';
  return <span className={`chip ${k}`}>{c.charAt(0) + c.slice(1).toLowerCase()}</span>;
}
export function Pressure({ p }) {
  if (!p) return <span className="muted">—</span>;
  const k = p === 'HIGH' ? 'bad' : p === 'MODERATE' ? 'warn' : 'good';
  return <span className={`chip ${k}`}>{p.charAt(0) + p.slice(1).toLowerCase()}</span>;
}

export function Card({ title, sub, actions, children, className = '', style, id }) {
  return (
    <section className={`card ${className}`} style={style} id={id}>
      {(title || actions) && (
        <div className="card-h">
          <div style={{ minWidth: 0 }}>{title && <h2>{title}</h2>}{sub && <div className="sub">{sub}</div>}</div>
          {actions && <div className="row">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, unit, detail, spark, tone }) {
  return (
    <div className="stat">
      <div className="eyebrow">{label}</div>
      <div className="row between" style={{ alignItems: 'flex-end' }}>
        <div className="v">{value}{unit && <small>{unit}</small>}</div>
        {spark}
      </div>
      {detail && <div className={`d ${tone || ''}`}>{detail}</div>}
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}>{t.label}{t.n !== undefined && <span className="n">{t.n}</span>}</button>
      ))}
    </div>
  );
}

// Sortable table. columns: [{key, label, render?, sort?: (row)=>value, align?, width?}]
export function Table({ columns, rows, onRow, rowClass, initialSort, maxHeight = 560, empty = 'Nothing to show', limit }) {
  const [sort, setSort] = useState(initialSort || null);
  const [showAll, setShowAll] = useState(false);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key); if (!col) return rows;
    const f = col.sort || ((r) => r[col.key]);
    return [...rows].sort((a, b) => { const x = f(a), y = f(b); const c = x === y ? 0 : x === null || x === undefined ? 1 : y === null || y === undefined ? -1 : x > y ? 1 : -1; return sort.dir === 'asc' ? c : -c; });
  }, [rows, sort, columns]);
  const shown = limit && !showAll ? sorted.slice(0, limit) : sorted;
  return (
    <div className="tbl-wrap">
      <div className="tbl-scroll" style={{ maxHeight }}>
        <table className="tbl">
          <thead><tr>{columns.map((c) => (
            <th key={c.key} className={`${c.align === 'r' ? 'r' : ''} ${c.nosort ? '' : 'sortable'}`} style={{ width: c.width }}
              onClick={() => !c.nosort && setSort((s) => ({ key: c.key, dir: s && s.key === c.key && s.dir === 'desc' ? 'asc' : 'desc' }))}
              aria-sort={sort?.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
              {c.label}{sort?.key === c.key ? (sort.dir === 'asc' ? ' ↑' : ' ↓') : ''}
            </th>))}</tr></thead>
          <tbody>
            {shown.length === 0 && <tr><td colSpan={columns.length}><div className="empty">{empty}</div></td></tr>}
            {shown.map((r, i) => (
              <tr key={r.vin || r.id || i} className={`${onRow ? 'click' : ''} ${rowClass ? rowClass(r) : ''}`} onClick={onRow ? () => onRow(r) : undefined}>
                {columns.map((c) => <td key={c.key} className={`${c.align === 'r' ? 'r num' : ''} ${c.cls || ''}`}>{c.render ? c.render(r) : r[c.key] ?? '—'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {limit && sorted.length > limit && (
        <div style={{ padding: 8, borderTop: '1px solid var(--line)', textAlign: 'center' }}>
          <button className="btn ghost sm" onClick={() => setShowAll((x) => !x)}>{showAll ? 'Show fewer' : `Show all ${sorted.length}`}</button>
        </div>
      )}
    </div>
  );
}

export function Drawer({ open, onClose, title, sub, children, width }) {
  useEffect(() => { if (!open) return; const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" style={width ? { width: `min(${width}px, 100%)` } : undefined} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : 'Details'}>
        <div className="drawer-h"><div style={{ flex: 1, minWidth: 0 }}>{typeof title === 'string' ? <h2>{title}</h2> : title}{sub && <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>{sub}</div>}</div><button className="btn ghost sm" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
        <div className="drawer-b">{children}</div>
      </aside>
    </>
  );
}

export function Modal({ open, onClose, title, sub, children, footer, step, steps }) {
  useEffect(() => { if (!open) return; const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-h"><div style={{ flex: 1, display: 'grid', gap: 8 }}>{steps && <div className="steps">{Array.from({ length: steps }, (_, i) => <span key={i} className={i <= step ? 'on' : ''} />)}</div>}<h2>{title}</h2>{sub && <div className="muted" style={{ fontSize: 13 }}>{sub}</div>}</div><button className="btn ghost sm" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
        <div className="modal-b">{children}</div>
        {footer && <div className="modal-f">{footer}</div>}
      </div>
    </>
  );
}

export function Dropzone({ onFiles, label = 'Drop files here', hint, accept = '.csv,.xls,.xlsx,.html,.htm', multiple = true, compact }) {
  const [over, setOver] = useState(false); const inp = useRef(null);
  return (
    <div className={`drop ${over ? 'over' : ''}`} style={compact ? { padding: 12 } : undefined}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files?.length) onFiles([...e.dataTransfer.files]); }}
      onClick={() => inp.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && inp.current?.click()}>
      <Icon name="upload" size={22} style={{ color: 'var(--accent)' }} />
      <div className="big">{label}</div>
      {hint && <div className="muted" style={{ fontSize: 12.5 }}>{hint}</div>}
      <input ref={inp} type="file" accept={accept} multiple={multiple} hidden onChange={(e) => { if (e.target.files?.length) onFiles([...e.target.files]); e.target.value = ''; }} />
    </div>
  );
}

export function FitBars({ parts }) {
  const rows = [['Seller / source', parts.seller, 30], ['Model history', parts.model, 30], ['Year fit', parts.year, 15], ['Mileage fit', parts.miles, 15], ['Model recency', parts.recency, 10]];
  return (
    <div className="fitbars">
      {rows.map(([l, v, m]) => (
        <div key={l} className="fitbar"><span className="ink2">{l}</span><div className="bar-track"><div className="bar-fill" style={{ width: `${Math.max(0, Math.min(1, (v || 0) / m)) * 100}%` }} /></div><span className="num" style={{ textAlign: 'right' }}>{v ?? '—'}<span className="muted">/{m}</span></span></div>
      ))}
    </div>
  );
}

export function Toast({ msg }) { return msg ? <div className="toast" role="status">{msg}</div> : null; }

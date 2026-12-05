"""SAA Buyer Scout scoring engine, v2.2 (2026-10-28; scoring unchanged since v2, 2026-10-14).

score_week(run_path, inv_path, hist_path, auction) scores every run-list row and returns a dict of frames.
Run it on any week's files: the Week-over-Week section re-scores the Oct 7 run list with this same engine.

Dealer Fit (0-100), per the project instructions revised 2026-10-13:
  Seller/Source Fit  30 = relationship depth (<=20) + seller recency (<=4) + same model from same seller (<=6)
  Historical Model Fit 30 = 9*log2(1+dates) + 1.5*(purchases-dates), capped 30
  Year Fit 15, Mileage Fit 15, Model Recency 10
  Models with no Southern history get Model Fit 0, Recency 0 and half-weight Year/Mileage fit against the
  dealer's overall 10th-90th percentile band, so only seller + generic fit can lift them.
  Caps: 1 historical purchase -> 60, 2 -> 75. Variants not in history (hybrid, coupe/cabrio, perf, EV)
  take 15% off the vehicle (non-seller) points.
"""
import math, re, numpy as np, pandas as pd
from load import load_inv_raw, load_hist, load_run
from canon import canon_run, canon_inv, canon_hist, norm, norm_seller, FAMILY

num = lambda s: pd.to_numeric(s.astype(str).str.replace(',', ''), errors='coerce')
TIERS = ['A', 'B', 'C', 'D']
def drop(t, k): return TIERS[min(3, TIERS.index(t) + k)]
COND_RE = r'engine noise|engine knock|transmission|trans issue|frame|structural|flood|no start|check engine|mechanical|salvage|airbag|branded title|rebuilt title'


def prep_inventory(path, auction, dup_prefixes=('AAA', 'MMM', 'CCC')):
    raw = load_inv_raw(path)
    inv = raw[raw.Count.str.match(r'^\d+$')].copy()
    for c in ['Year', 'Mileage', 'Age', 'Purchase Price', 'Repairs', 'Internet Price', 'In-Store Price',
              'Cost, Total', 'J. D. POWER Retail', 'J. D. POWER Trade-in', 'Wholesale Price']:
        if c in inv: inv[c] = num(inv[c])
    inv['Purchase Date'] = pd.to_datetime(inv['Purchase Date'], format='%m/%d/%Y', errors='coerce')
    inv['Vin6'] = inv['Vin - Last 6'].str.upper().str.strip()
    if 'Vin' in inv: inv['Vin'] = inv['Vin'].str.upper().str.strip()
    inv[['MK', 'BASE', 'VAR']] = [canon_inv(a, b, c) for a, b, c in zip(inv.Make, inv.Model, inv.Trim)]
    inv['Key6'] = inv.Vin6 + '|' + inv.Year.astype(int).astype(str)
    # Duplicate/internal records. Dealer rule (2026-10-14): any Stock # starting AAA or MMM is not a separate vehicle and is
    # excluded everywhere. v2.2 (2026-10-28) applies the same rule to CCC/CCCC records, which first appeared in the Oct 27
    # report and follow the identical pattern (VIN one character off a normal C- record and failing the check digit); this
    # extension is disclosed in the report and awaits the dealer's confirmation. Pass dup_prefixes=('AAA', 'MMM') for the
    # dealer rule alone. The normal record is the canonical vehicle; Shadow_Of / Shadow_Stock record the pairing.
    inv['Shadow'] = inv['Stock #'].str.match(r'^(' + '|'.join(dup_prefixes) + ')')
    inv['Dup_Rule'] = np.where(inv['Stock #'].str.match(r'^(AAA|MMM)'), 'AAA/MMM (dealer rule)', np.where(inv.Shadow, 'CCC (extended rule, v2.2)', ''))
    inv['Shadow_Of'] = ''; inv['Shadow_Stock'] = ''; inv['Shadow_Age'] = np.nan
    ham = lambda a, b: sum(x != y for x, y in zip(a, b)) if len(a) == len(b) else 99
    has_vin = 'Vin' in inv and inv['Vin'].str.len().eq(17).any()
    for i, x in inv[inv.Shadow].iterrows():
        g = inv[(~inv.Shadow) & (inv.Year == x.Year) & (inv.Make == x.Make) & (inv.Model == x.Model)]
        if has_vin: g = g[g.Vin.map(lambda v: ham(v, x.Vin) <= 1)]   # twin = same year/make/model, VIN at most 1 character off
        else: g = g[g.Mileage == x.Mileage]                          # Oct 7 layout has no full VIN: same mileage
        if len(g) == 1:
            inv.at[i, 'Shadow_Of'] = g['Stock #'].iloc[0]
            inv.loc[g.index, 'Shadow_Stock'] = x['Stock #']; inv.loc[g.index, 'Shadow_Age'] = x.Age
    # Buyer identity from the normal Stock # prefix (dealer, 2026-10-14): A- = Buyer A, M- = Buyer M, C- = Buyer C
    inv['Buyer'] = np.where(inv.Shadow, '', inv['Stock #'].str.extract(r'^([AMC])-', expand=False).fillna('UNKNOWN'))
    return raw, inv


def prep_history(paths, run_frames=()):
    """paths: one history CSV or a list of them (e.g. saa-saved-vehicles.csv + a weekly purchases file).
    Rows are combined and de-duplicated by VIN, keeping the first file's row."""
    paths = [paths] if isinstance(paths, str) else list(paths)
    parts = []
    for p in paths:
        d = load_hist(p); d['Source_File'] = '/'.join(p.rstrip('/').split('/')[-2:]); parts.append(d)
    h = pd.concat(parts, ignore_index=True)
    h['Vin'] = h.Vin.map(norm)
    h = h[~h.Vin.duplicated(keep='first')].reset_index(drop=True)
    h['Auction Date'] = pd.to_datetime(h['Auction Date'], errors='coerce')
    h['Model'] = h.Model.map(norm)
    h['Seller'] = h.Dealership.map(norm_seller)
    h[['MK', 'BASE', 'VAR']] = [canon_hist(m) for m in h.Model]
    # Make check: VIN WMI (first 3 chars) -> Make, learned empirically from the supplied run lists
    wmi = pd.concat([f[['VIN', 'Make']] for f in run_frames]) if run_frames else pd.DataFrame(columns=['VIN', 'Make'])
    wmi = wmi.assign(W=wmi.VIN.str[:3], Make=wmi.Make.map(norm)).groupby('W').Make.agg(lambda s: s.value_counts().index[0] if s.value_counts().iloc[0] / len(s) >= .98 else None)
    h['WMI_Make'] = h.Vin.str[:3].map(wmi)
    return h


def score_week(run_path, inv_path, hist_path, auction, extra_runs=(), link_invs=(), recent_start=None, dup_prefixes=('AAA', 'MMM', 'CCC'), aging_rule='median', aging_drop='v2.4'):
    AUCTION = pd.Timestamp(auction)
    r = load_run(run_path)
    for c in ['Make', 'Model', 'VIN', 'Color', 'Drive', 'Engine', 'Transmission']:
        r[c] = r[c].map(norm)
    r['SellerRaw'] = r.Seller.map(norm); r['Seller'] = r.Seller.map(norm_seller)
    r[['MK', 'BASE', 'VAR']] = [canon_run(a, b) for a, b in zip(r.Make, r.Model)]
    inv_raw, inv_all = prep_inventory(inv_path, AUCTION, dup_prefixes)
    inv = inv_all[~inv_all.Shadow].copy()  # one row per physical vehicle
    h = prep_history(hist_path, [r] + list(extra_runs))
    RECENT = pd.Timestamp(recent_start) if recent_start else AUCTION - pd.Timedelta(days=30)
    h['Recent'] = h['Auction Date'] >= RECENT  # the latest ~30-day purchase file (reported separately, not scored differently)

    # ---- link history -> inventory (normal records only): full VIN when present, else VIN last-6 + year + mileage ----
    h['In_Stock'] = False; h['Stock_Age'] = np.nan; h['Buyer'] = 'UNKNOWN'; h['Buyer_Link'] = ''; h['Stock #'] = ''
    inv['From_SAA_History'] = False
    def _match(df, row):
        if 'Vin' in df: c = df[df.Vin == row.Vin]
        else: c = df[(df.Vin6 == row.Vin[-6:]) & (df.Year == row.Year) & ((df.Mileage - row.Miles).abs() < 5000)]
        return c if len(c) == 1 else c.iloc[0:0]
    prior = [prep_inventory(p, None, dup_prefixes)[1] for p in link_invs]
    for idx, row in h.iterrows():
        cand = _match(inv, row)
        if len(cand):
            c = cand.iloc[0]
            h.at[idx, 'In_Stock'] = True; h.at[idx, 'Stock_Age'] = c.Age; h.at[idx, 'Stock #'] = c['Stock #']
            inv.loc[cand.index, 'From_SAA_History'] = True
            inv.loc[cand.index, 'SAA_Seller'] = row.Seller; inv.loc[cand.index, 'SAA_Price'] = row['Sale Price']
            if c.Buyer in ('A', 'M', 'C'):
                h.at[idx, 'Buyer'] = c.Buyer; h.at[idx, 'Buyer_Link'] = 'Full VIN to current inventory' if 'Vin' in inv else 'VIN last 6 + year + mileage'
            continue
        for pi in prior:
            cand = _match(pi[~pi.Shadow], row)
            if len(cand) and cand.iloc[0].Buyer in ('A', 'M', 'C'):
                h.at[idx, 'Buyer'] = cand.iloc[0].Buyer; h.at[idx, 'Stock #'] = cand.iloc[0]['Stock #']
                h.at[idx, 'Buyer_Link'] = 'VIN last 6 + year + mileage to prior inventory snapshot'
                break

    # ---- dealer buying profile ----
    prof = (h.groupby(['MK', 'BASE'])
              .agg(Purchases=('Vin', 'size'), Auction_Dates=('Auction Date', 'nunique'),
                   Year_Min=('Year', 'min'), Year_Max=('Year', 'max'), Year_Median=('Year', 'median'),
                   Miles_Min=('Miles', 'min'), Miles_Max=('Miles', 'max'), Miles_Median=('Miles', 'median'),
                   Price_Min=('Sale Price', 'min'), Price_Max=('Sale Price', 'max'), Price_Median=('Sale Price', 'median'),
                   Last_Purchase=('Auction Date', 'max'), First_Purchase=('Auction Date', 'min'),
                   Still_In_Stock=('In_Stock', 'sum'), Hist_Codes=('Model', lambda s: ', '.join(sorted(set(s)))),
                   Sellers=('Seller', 'nunique'),
                   Years=('Year', lambda s: sorted(s.tolist())))
              .reset_index().sort_values(['Purchases', 'Auction_Dates'], ascending=False))
    PROF = {(a, b): row for a, b, row in zip(prof.MK, prof.BASE, prof.itertuples())}
    OV = dict(miles_med=h.Miles.median(), y10=h.Year.quantile(.1), y90=h.Year.quantile(.9),
              m10=h.Miles.quantile(.1), m90=h.Miles.quantile(.9))

    # ---- seller profile ----
    def common(s):
        vc = s.value_counts(); return ', '.join(f"{k}×{v}" if v > 1 else k for k, v in vc.items())
    sp = (h.groupby('Seller')
            .agg(Purchases=('Vin', 'size'), Dates=('Auction Date', 'nunique'), First=('Auction Date', 'min'),
                 Last=('Auction Date', 'max'), Models=('Model', common),
                 Lines=('BASE', lambda s: s.nunique()),
                 Makes=('MK', common),
                 Year_Med=('Year', 'median'), Year_Min=('Year', 'min'), Year_Max=('Year', 'max'),
                 Miles_Med=('Miles', 'median'), Price_Med=('Sale Price', 'median'),
                 Recent_Purchases=('Recent', 'sum'), Recent_Dates=('Auction Date', lambda s: s[s >= RECENT].nunique()),
                 Raw_Names=('Dealership', lambda s: ' | '.join(sorted(set(s))))).reset_index())
    smodel = h.groupby(['Seller', 'MK', 'BASE']).agg(n=('Vin', 'size'), d=('Auction Date', 'nunique')).reset_index()
    rep = smodel[smodel.n >= 2]
    sp['Same_Model_Repeats'] = sp.Seller.map(lambda s: ', '.join(f"{b} ×{n} ({d} dates)" for b, n, d in rep[rep.Seller == s][['BASE', 'n', 'd']].itertuples(index=False)))
    def sclass(d): return 'PREFERRED' if d >= 3 else 'FAMILIAR'
    sp['Class'] = sp.Dates.map(sclass)
    run_ct = r.Seller.value_counts()
    sp['Run_Units'] = sp.Seller.map(run_ct).fillna(0).astype(int)
    sp = sp.sort_values(['Purchases', 'Dates', 'Last'], ascending=False)
    SP = {s: row for s, row in zip(sp.Seller, sp.itertuples())}
    SM = {(a, b, c): (n, d) for a, b, c, n, d in smodel.itertuples(index=False)}

    # ---- inventory baseline ----
    A = inv.Age
    BASE_STATS = dict(total=len(inv), median=A.median(), mean=A.mean(), p25=A.quantile(.25), p75=A.quantile(.75), max=A.max(), min=A.min())
    MED, P75 = BASE_STATS['median'], BASE_STATS['p75']; AGING_LINE = 1.5 * MED
    inv_model = (inv.groupby(['MK', 'BASE'])
                   .agg(Units=('Age', 'size'), Median_Age=('Age', 'median'), Oldest=('Age', 'max'), Newest=('Age', 'min'),
                        Ages=('Age', lambda s: sorted(s.astype(int).tolist(), reverse=True)),
                        Years=('Year', lambda s: sorted(s.astype(int).tolist())), From_SAA=('From_SAA_History', 'sum'),
                        Inv_Models=('Model', lambda s: ', '.join(sorted(set(s)))))
                   .reset_index())
    def inv_concern(units, med_age, oldest):
        if units >= 4 or (units >= 2 and med_age > AGING_LINE) or (units >= 2 and oldest > P75): return 'HIGH'
        if units >= 2 or (units == 1 and oldest > MED): return 'MODERATE'
        return 'LOW'
    inv_model['Inventory_Concern'] = [inv_concern(u, m, o) for u, m, o in zip(inv_model.Units, inv_model.Median_Age, inv_model.Oldest)]
    INV = {(a, b): row for a, b, row in zip(inv_model.MK, inv_model.BASE, inv_model.itertuples())}

    # ---- scoring components ----
    def model_pts(n, d): return 0.0 if n == 0 else min(30.0, 9 * math.log2(1 + d) + 1.5 * (n - d))
    def year_pts(y, p):
        if y in p.Years: return 15.0
        if p.Year_Min <= y <= p.Year_Max: return 12.0
        k = min(abs(y - p.Year_Min), abs(y - p.Year_Max)); return max(0.0, 12.0 - 3 * k)
    def miles_pts(m, p):
        if m < 1000 or m >= 900000: return 0.0
        w = p.Purchases / (p.Purchases + 2)
        target = w * p.Miles_Median + (1 - w) * OV['miles_med']
        lo, hi = min(p.Miles_Min, target) * 0.9, max(p.Miles_Max, target) * 1.1
        if lo <= m <= hi: return 15.0 - 4.5 * min(1, abs(math.log(m / target)) / 0.5)
        edge = lo if m < lo else hi
        return max(0.0, 10.5 - 10.5 * abs(math.log(m / edge)) / 0.6)
    def generic_pts(y, m):  # no model history: half-weight fit vs the dealer's overall band
        yp = 7.5 if OV['y10'] <= y <= OV['y90'] else max(0.0, 7.5 - 2.5 * min(abs(y - OV['y10']), abs(y - OV['y90'])))
        if m < 1000 or m >= 900000: mp = 0.0
        elif OV['m10'] <= m <= OV['m90']: mp = 7.5
        else:
            edge = OV['m10'] if m < OV['m10'] else OV['m90']; mp = max(0.0, 7.5 - 7.5 * abs(math.log(m / edge)) / 0.6)
        return yp, mp
    def recency_pts(last):
        days = (AUCTION - last).days
        return 10.0 if days <= 14 else 8.0 if days <= 35 else 5.0 if days <= 63 else 3.0
    def seller_pts(seller, key):
        s = SP.get(seller)
        if s is None: return 0.0, 0.0, 0.0, 'UNFAMILIAR', 0, 0, None, (0, 0)
        depth = min(20.0, 8 + 4 * (s.Dates - 1) + (s.Purchases - s.Dates))
        days = (AUCTION - s.Last).days
        rec = 4.0 if days <= 21 else 3.0 if days <= 42 else 2.0 if days <= 70 else 1.0
        smn = SM.get((seller, key[0], key[1]), (0, 0))
        same = 0.0 if smn[0] == 0 else 4.0 if smn[0] == 1 else 6.0
        return depth, rec, same, s.Class, int(s.Purchases), int(s.Dates), s.Last, smn

    out = []
    for row in r.itertuples():
        key = (row.MK, row.BASE)
        p = PROF.get(key); fam_w = 1.0; match_type = 'Exact model'
        if p is None and key in FAMILY:
            fk, fam_w = FAMILY[key]; p = PROF.get(fk); match_type = f'Related model ({fk[1]})'
        sd, sr, ss, scls, sn, sdt, slast, smn = seller_pts(row.Seller, key if match_type == 'Exact model' else (None, None))
        seller_fit = min(30.0, sd + sr + ss)
        rec = dict(idx=row.Index, Seller_Class=scls, Seller_Hist_Buys=sn, Seller_Hist_Dates=sdt,
                   Seller_Last=(slast.date().isoformat() if slast is not None else ''),
                   Same_Seller_Model_Buys=int(smn[0]), Same_Seller_Model_Dates=int(smn[1]),
                   Fit_Seller=round(seller_fit, 1), Fit_Seller_Depth=sd, Fit_Seller_Recency=sr, Fit_Seller_SameModel=ss)
        if p is None:
            yp, mp = generic_pts(row.Year, row.Mileage)
            fit = seller_fit + yp + mp
            rec.update(Hist_Matches=0, Hist_Dates=0, Match_Type='No history', Fit_Model=0.0, Fit_Year=yp, Fit_Miles=round(mp, 1),
                       Fit_Recency=0.0, Dealer_Fit=round(fit), Generic_Band=(yp == 7.5 and mp == 7.5))
        else:
            n, d = int(p.Purchases), int(p.Auction_Dates)
            f = model_pts(n, d); yp = year_pts(row.Year, p); mp = miles_pts(row.Mileage, p); rp = recency_pts(p.Last_Purchase)
            veh = f + yp + mp + rp
            if row.VAR:
                hv = set(h[(h.MK == p.MK) & (h.BASE == p.BASE)].VAR)
                if row.VAR not in hv: veh *= 0.85
            veh *= fam_w
            cap = 60 if n == 1 else 75 if n == 2 else 100
            fit = round(min(veh + seller_fit, cap))
            rec.update(Hist_Matches=n, Hist_Dates=d, Dealer_Fit=fit, Match_Type=match_type, Generic_Band=False,
                       Fit_Model=round(f, 1), Fit_Year=yp, Fit_Miles=round(mp, 1), Fit_Recency=rp,
                       Hist_Years=(f"{p.Year_Min}–{p.Year_Max}" if p.Year_Min != p.Year_Max else f"{p.Year_Min}"),
                       Hist_Miles=f"{int(p.Miles_Min):,}–{int(p.Miles_Max):,}", Hist_Median_Miles=int(p.Miles_Median),
                       Hist_Median_Price=int(p.Price_Median), Hist_Price_Range=f"${int(p.Price_Min):,}–${int(p.Price_Max):,}",
                       Hist_Last=p.Last_Purchase.date().isoformat(), Hist_Still_In_Stock=int(p.Still_In_Stock))
        iv = INV.get(key)
        if iv is None:
            rec.update(Same_Model_In_Stock=0, Comp_Ages='', Comp_Median_Age=np.nan, Comp_Oldest=np.nan, Inventory_Pressure='LOW')
        else:
            rec.update(Same_Model_In_Stock=int(iv.Units), Comp_Ages=', '.join(map(str, iv.Ages)), Comp_Median_Age=float(iv.Median_Age),
                       Comp_Oldest=int(iv.Oldest), Inventory_Pressure=iv.Inventory_Concern)
        aging = False
        if rec['Hist_Matches'] >= 2 and iv is not None:
            # v2.3 (user-approved 2026-10-28): 2+ units warn on median comparable age only; one stale unit no longer triggers it
            if aging_rule == 'v2.2': hit = iv.Units >= 2 and (iv.Median_Age > AGING_LINE or iv.Oldest > P75)
            else: hit = iv.Units >= 2 and iv.Median_Age > AGING_LINE
            if hit or (iv.Units == 1 and iv.Oldest > P75):
                aging = True
        rec['Aging_Warning'] = aging
        g = row._13
        flags = []
        if pd.isna(g): flags.append('No grade')
        elif g < 2.0: flags.append('LOW GRADE')
        notes = '' if pd.isna(row.Notes) else str(row.Notes)
        if re.search(COND_RE, notes, re.I): flags.append('CONDITION REVIEW REQUIRED')
        if row.Mileage < 1000 or row.Mileage >= 300000: flags.append('Mileage anomaly')
        rec['Condition_Flag'] = '; '.join(flags)
        n = rec['Hist_Matches']; d = rec['Hist_Dates']
        if n == 0: conf = 'LOW'
        elif n >= 4 and d >= 4 and rec['Match_Type'] == 'Exact model': conf = 'HIGH'
        elif d >= 2 and rec['Match_Type'] == 'Exact model': conf = 'MEDIUM'
        else: conf = 'LOW'
        if scls == 'UNFAMILIAR' and conf == 'HIGH': conf = 'MEDIUM'
        rec['Confidence'] = conf
        fit = rec['Dealer_Fit']; pr = rec['Inventory_Pressure']
        if n == 0:
            # seller-driven watch: no model history, but a PREFERRED seller and a vehicle inside the dealer's overall band
            tier = 'C' if (scls == 'PREFERRED' and rec['Generic_Band']) else 'D'
            rec['Seller_Driven'] = tier == 'C'; rec['Vehicle_Floor_Fail'] = False
        else:
            rec['Seller_Driven'] = False
            seller_ok_A = scls == 'PREFERRED' or (scls == 'FAMILIAR' and smn[0] >= 1)
            veh_ok = rec['Fit_Year'] >= 6 and rec['Fit_Miles'] >= 6  # A/B floor: the car itself must resemble what the dealer buys
            rec['Vehicle_Floor_Fail'] = not veh_ok
            if fit >= 75 and conf in ('HIGH', 'MEDIUM') and n >= 3 and seller_ok_A and veh_ok: tier = 'A'
            elif fit >= 62 and conf in ('HIGH', 'MEDIUM') and veh_ok: tier = 'B'
            elif fit >= 45: tier = 'C'
            else: tier = 'D'
            if tier == 'A' and pr == 'MODERATE': tier = 'B'
            rec['Tier_Before_Aging'] = tier  # reporting only (v2.2 what-if)
            # v2.4 (approved by the user 2026-11-25): an aging warning drops one tier, not two, for a deep-history model
            # (3+ buys on 3+ dates) from a PREFERRED seller; otherwise two. aging_drop='v2.3' restores two tiers everywhere.
            deep = n >= 3 and d >= 3 and scls == 'PREFERRED'
            if aging: tier = drop(tier, 1 if (deep and aging_drop == 'v2.4') else 2)
            elif pr == 'HIGH': tier = drop(tier, 1)
        if any(x in rec['Condition_Flag'] for x in ('LOW GRADE', 'CONDITION REVIEW', 'Mileage anomaly')): tier = drop(tier, 1)
        rec['Priority'] = tier
        out.append(rec)

    S = pd.DataFrame(out).set_index('idx')
    R = r.join(S)
    R['Vehicle'] = R.Year.astype(str) + ' ' + R.Make + ' ' + R.Model
    R['Lane/Lot'] = R.Lane.astype(str) + '/' + R.Lot.astype(str)
    # per-model cap on A/B and C (unchanged from v1)
    CAP = {'HIGH': 2, 'MODERATE': 2, 'LOW': 3}
    R['Capped'] = False
    ab = R[R.Priority.isin(['A', 'B'])].sort_values(['Dealer_Fit', 'Mileage'], ascending=[False, True])
    for key, g in ab.groupby(['MK', 'BASE']):
        for ix in g.index[CAP[g.Inventory_Pressure.iloc[0]]:]:
            R.at[ix, 'Priority'] = drop(R.at[ix, 'Priority'], 1); R.at[ix, 'Capped'] = True
    cc = R[(R.Priority == 'C') & (R.Hist_Matches > 0)].sort_values(['Dealer_Fit', 'Mileage'], ascending=[False, True])
    for key, g in cc.groupby(['MK', 'BASE']):
        for ix in g.index[5:]:
            R.at[ix, 'Priority'] = 'D'; R.at[ix, 'Capped'] = True
    R['P_ord'] = R.Priority.map({'A': 0, 'B': 1, 'C': 2, 'D': 3})
    return dict(R=R, r=r, h=h, inv=inv, inv_all=inv_all, inv_raw=inv_raw, prof=prof, PROF=PROF, sp=sp, SP=SP, smodel=smodel,
                inv_model=inv_model, INV=INV, BASE_STATS=BASE_STATS, MED=MED, P75=P75, AGING_LINE=AGING_LINE, OV=OV,
                AUCTION=AUCTION, RECENT=RECENT)


def vin_check_ok(v):
    """ISO 3779 / North American VIN check digit (position 9). None if the VIN has illegal characters."""
    tr = {**{str(i): i for i in range(10)}, **dict(zip('ABCDEFGH', range(1, 9))), **dict(zip('JKLMN', range(1, 6))), 'P': 7, 'R': 9,
          **dict(zip('STUVWXYZ', range(2, 10)))}
    wt = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2]
    v = str(v).upper()
    if len(v) != 17 or any(c not in tr for c in v): return None
    s = sum(tr[c] * w for c, w in zip(v, wt)) % 11
    return v[8] == ('X' if s == 10 else str(s))


BUYERS = ('A', 'M', 'C')
def buyer_fit(R, h, inv):
    """Buyer Fit (tie-breaker only, never part of Dealer Fit). Evidence per buyer, from purchases reliably linked to an
    A-/M-/C- stock record plus that buyer's current non-SAA inventory:
      4 x same seller + same model, 2 x same model, 1.5 x same seller, 0.5 x same model in current stock (other sources).
    HIGH: seller+model match, or 2+ model buys and 1+ seller buy, with >=60% of the evidence.
    MEDIUM: 2+ model buys, or 1 model + 1 seller buy, or 2+ seller buys, with >=50% of the evidence. LOW: anything else."""
    hl = h[h.Buyer.isin(BUYERS)]
    other = inv[(~inv.From_SAA_History) & inv.Buyer.isin(BUYERS)]
    sm = hl.groupby(['Buyer', 'Seller', 'MK', 'BASE']).size(); m = hl.groupby(['Buyer', 'MK', 'BASE']).size()
    s = hl.groupby(['Buyer', 'Seller']).size(); im = other.groupby(['Buyer', 'MK', 'BASE']).size()
    g = lambda ser, k: int(ser.get(k, 0))
    out = []
    for x in R.itertuples():
        ev = {}
        for b in BUYERS:
            e = dict(sm=g(sm, (b, x.Seller, x.MK, x.BASE)), m=g(m, (b, x.MK, x.BASE)), s=g(s, (b, x.Seller)), im=g(im, (b, x.MK, x.BASE)))
            e['score'] = 4 * e['sm'] + 2 * e['m'] + 1.5 * e['s'] + 0.5 * e['im']; ev[b] = e
        tot = sum(e['score'] for e in ev.values())
        if tot == 0:
            out.append(('UNKNOWN', 'UNKNOWN', 'insufficient linked history')); continue
        b = max(ev, key=lambda k: ev[k]['score']); e = ev[b]; share = e['score'] / tot
        if (e['sm'] >= 1 or (e['m'] >= 2 and e['s'] >= 1)) and share >= .6: fit = 'HIGH'
        elif (e['m'] >= 2 or (e['m'] >= 1 and e['s'] >= 1) or e['s'] >= 2) and share >= .5: fit = 'MEDIUM'
        else: fit = 'LOW'
        bits = []
        if e['sm']: bits.append(f"bought {e['sm']} {x.BASE} from this seller")
        if e['m']: bits.append(f"{e['m']} linked {x.BASE} buy{'s' if e['m'] != 1 else ''}")
        if e['s']: bits.append(f"{e['s']} linked buy{'s' if e['s'] != 1 else ''} from this seller")
        if e['im']: bits.append(f"{e['im']} {x.BASE} in stock from other sources")
        rivals = ', '.join(f"{k} {ev[k]['score']:g}" for k in BUYERS if k != b and ev[k]['score'])
        out.append((b, fit, '; '.join(bits) + f" (evidence {e['score']:g} vs " + (rivals or 'none for other buyers') + ')'))
    R['Most_Likely_Buyer'] = [o[0] if o[1] != 'UNKNOWN' else '' for o in out]
    R['Buyer_Fit'] = [o[1] for o in out]
    R['Buyer_Why'] = [o[2] for o in out]
    R['Buyer_Fit_Text'] = [f"{o[1]} — Buyer {o[0]}" if o[1] != 'UNKNOWN' else 'UNKNOWN — insufficient linked history' for o in out]
    R['Buyer_Rank'] = R.Buyer_Fit.map({'HIGH': 0, 'MEDIUM': 1, 'LOW': 2, 'UNKNOWN': 3})
    return R

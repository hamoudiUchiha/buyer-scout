"""Score the SYNTHETIC sample week with the Python engine.

Usage (from the repository root):
    python3 scoring/run_sample.py                      # prints a summary, writes scoring/output/sample_scored.csv
    python3 scoring/run_sample.py --out some/file.csv

The sample files in app/sample/ are made up (see app/pipeline/make_sample.py). They use the same columns as the
real auction run list, purchase history and inventory exports, so the engine runs on them unchanged.
"""
import argparse, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from engine import score_week  # noqa: E402

S = os.path.join(HERE, '..', 'app', 'sample')
COLS = ['Lane', 'Lot', 'VIN', 'Year', 'Make', 'Model', 'Mileage', 'Seller', 'Seller_Class', 'Dealer_Fit', 'Priority',
        'Inventory_Pressure', 'Aging_Warning', 'Fit_Seller', 'Fit_Model', 'Fit_Year', 'Fit_Miles', 'Fit_Recency']

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=os.path.join(HERE, 'output', 'sample_scored.csv'))
    a = ap.parse_args()
    X = score_week(os.path.join(S, 'sample-run-list-2026-11-25.csv'), os.path.join(S, 'sample-inventory.csv'),
                   os.path.join(S, 'sample-purchase-history.csv'), '2026-11-25', dup_prefixes=('RRR',))
    R = X['R'].sort_values(['Dealer_Fit'], ascending=False)
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    R[[c for c in COLS if c in R.columns]].to_csv(a.out, index=False)
    print(f"SYNTHETIC sample, auction 2026-11-25: {len(R)} run-list cars, {len(X['inv'])} inventory units, {len(X['h'])} past purchases")
    print('Priority counts:', R.Priority.value_counts().reindex(['A', 'B', 'C', 'D']).fillna(0).astype(int).to_dict())
    print(f"Dealer inventory age: median {X['MED']:.0f} days, p75 {X['P75']:.0f} days")
    print('Top 5:')
    for _, r in R[R.Priority.isin(['A', 'B'])].head(5).iterrows():
        print(f"  {r.Priority}  fit {r.Dealer_Fit:>5}  lane {r.Lane}/{r.Lot}  {r.Year} {r.Make} {r.Model}  ({r.Seller}, {r.Seller_Class})")
    print('Wrote', os.path.relpath(a.out))

if __name__ == '__main__':
    main()

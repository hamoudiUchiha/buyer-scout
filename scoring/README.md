# Scoring engine (Python)

The reference implementation of the Buyer Scout scoring rules. The weekly reports for the partner dealership were
produced with this engine; the web app's `app/src/engine.js` is a port of it, and `app/test/parity.mjs` checks that
the two agree car for car.

| File | What it does |
|---|---|
| `load.py` | Reads the run list, purchase history and inventory (CSV, or the dealer system's HTML-in-.xls/.xlsx export). |
| `canon.py` | Normalizes model names across the three files (for example `F150` / `F-150 LARIAT` → Ford F-150) and seller names. |
| `engine.py` | `score_week(run, inventory, history, auction_date, ...)`: builds the buying profile, seller profile and inventory baseline, then scores every run-list car (Dealer Fit 0–100, Inventory Pressure, Aging Warning, Priority A–D). |
| `run_sample.py` | Scores the SYNTHETIC sample week and writes `output/sample_scored.csv`. |

```bash
pip install -r scoring/requirements.txt
python3 scoring/run_sample.py
```

Stock-number prefixes for the three buyers (`A-`, `M-`, `C-`) and the duplicate prefixes (`AAA`, `MMM`, `CCC`) are the
partner dealership's conventions and are defaults in `engine.py`; pass `dup_prefixes=` for another dealer (the sample
uses `RRR`). The full rules are in [`../docs/METHOD.md`](../docs/METHOD.md).

The weekly report writer (a long script that turned these results into the 12-section report and the 10-sheet Excel
workbook) is left out of this repository because it embedded the partner dealership's file paths and week-specific
findings.

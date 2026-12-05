# Buyer Scout web app

A single-page React app for the weekly cycle: upload the run list and inventory, get a ranked run sheet, upload what
was actually bought, and see the scout grade itself. It opens on a **synthetic demo dealership** (Riverside Auto
Group, built from [`sample/`](sample/)); you can also add a dealership of your own from the account menu.

## Run it

```bash
cd app
npm install
npm run build          # builds data/demo.json from the SYNTHETIC sample, then dist/index.html
npx serve dist         # or: python3 -m http.server -d dist 8000
```

Open the printed address. Everything runs in the browser; uploaded files stay in the browser's local storage.

To try the full weekly cycle yourself: account menu → **Add a dealership** → **Use a sample dealership**, then on the
Week page drop `sample/sample-run-list-2026-11-25.csv`, and after "the sale" drop `sample/sample-purchases-2026-11-25.csv`.

## Tests

```bash
node test/sample_flow.mjs   # end-to-end: onboard → score a week → grade it, on the synthetic sample
node test/parity.mjs        # browser engine vs Python engine: same Dealer Fit and Priority for all 540 sample cars
```

## Ask the scout (AI chat)

The chat panel calls Claude through the claude.ai Artifact runtime (`window.claude`), so it only answers when the page
is published as a Claude Artifact; opened from a plain web server the rest of the app works and the chat reports that
it is unavailable. No API key is stored anywhere in the code. It gets a context pack built from the active account
(history, inventory, scored weeks, grading, method) and read-only tools (search the run list, open a car, check
inventory, look up a seller, read the evaluation). To host it outside claude.ai, replace that call with a server-side
call to the Claude Messages API with the same tools.

## Layout

- `src/engine.js` scoring engine (port of `../scoring/engine.py`), `src/store.js` weekly cycle (onboard, build week, grade week), `src/parse.js` file detection, `src/metrics.js` evaluation metrics, the rest is UI.
- `scripts/make_demo.mjs` builds the demo account from the sample files.
- `pipeline/make_sample.py` generates the synthetic sample.
- `build.mjs` bundles everything into one self-contained `dist/index.html`.

The private build used with the real dealership also had a "live data" mode that read a confidential data file; that
code path and the data are removed from this public version.

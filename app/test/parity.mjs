// Parity test: the browser engine (src/engine.js) must give the same Dealer Fit and Priority as the Python
// engine (scoring/engine.py) for every car in the SYNTHETIC sample run list.
// Run from app/:  node test/parity.mjs   (needs python3 with pandas, numpy and openpyxl)
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import Papa from 'papaparse';
import { prepRun, prepInventory, prepHistory, scoreWeek, setBuyerCodes } from '../src/engine.js';

const out = path.join(os.tmpdir(), 'buyer-scout-py-sample.csv');
execFileSync('python3', ['../scoring/run_sample.py', '--out', out], { stdio: 'inherit' });

setBuyerCodes(['R', 'J']);
const rd = (f) => Papa.parse(fs.readFileSync('sample/' + f, 'utf8'), { header: true, skipEmptyLines: true }).data;
const run = prepRun(rd('sample-run-list-2026-11-25.csv'));
const inv = prepInventory(rd('sample-inventory.csv'), ['RRR']);
const hist = prepHistory(rd('sample-purchase-history.csv'), [run]);
const res = scoreWeek({ run, units: inv.units, hist: hist.rows, auction: '2026-11-25' });

const py = new Map(Papa.parse(fs.readFileSync(out, 'utf8'), { header: true, skipEmptyLines: true }).data.map((r) => [r.VIN.toUpperCase(), r]));
let diffs = 0;
for (const r of res.rows) {
  const p = py.get(r.vin);
  if (!p) { diffs++; console.log('missing in Python output', r.vin); continue; }
  if (Number(p.Dealer_Fit) !== r.fit || p.Priority !== r.tier) { diffs++; console.log('diff', r.vin, 'py', p.Dealer_Fit, p.Priority, 'js', r.fit, r.tier); }
}
if (py.size !== res.rows.length) { diffs++; console.log('row count differs', py.size, res.rows.length); }
console.log(`parity: ${res.rows.length} cars, ${diffs} differences`);
process.exit(diffs ? 1 : 0);

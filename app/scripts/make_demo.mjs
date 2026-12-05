// Builds data/demo.json, the default account the app opens on, from the SYNTHETIC sample files in sample/.
// It runs the same weekly cycle a dealer would: onboard (inventory + purchase history), score the
// 2026-11-25 run list, then grade that week against the sample post-auction purchase file.
// Every dealer, seller, VIN, stock number and price in the output is made up (see pipeline/make_sample.py).
import fs from 'fs';
import Papa from 'papaparse';
import { onboard, buildWeek, closeWeek } from '../src/store.js';
import { setBuyerCodes } from '../src/engine.js';

const rd = (f) => Papa.parse(fs.readFileSync('sample/' + f, 'utf8'), { header: true, skipEmptyLines: true }).data;
const meta = {
  id: 'demo', name: 'Riverside Auto Group', auction: 'Southern Auto Auction', auctionShort: 'SAA', auctionDay: 'Wednesday',
  buyers: [{ code: 'R', name: 'Buyer R' }, { code: 'J', name: 'Buyer J' }], dupPrefixes: ['RRR'], since: '2026-11-24', sample: true,
};
setBuyerCodes(meta.buyers.map((b) => b.code));
const inv = rd('sample-inventory.csv'), hist = rd('sample-purchase-history.csv');
const run = rd('sample-run-list-2026-11-25.csv'), pur = rd('sample-purchases-2026-11-25.csv');

const { bundle } = onboard(meta, { invRows: inv, invFile: 'sample-inventory.csv', histRows: hist, histFile: 'sample-purchase-history.csv' });
bundle.dealer.id = 'demo';
bundle.snapshots[0].date = '2026-11-24'; // the sample inventory report date
const week = buildWeek(bundle, { runRows: run, runFile: 'sample-run-list-2026-11-25.csv', auction: '2026-11-25' });
const closed = closeWeek({ ...bundle, weeks: [week] }, week, pur, 'sample-purchases-2026-11-25.csv');
bundle.weeks = [closed.week];
bundle.history = [...bundle.history, ...closed.historyAdded]; // historyAdded is already de-duplicated by VIN
bundle.history.sort((x, y) => (x.date < y.date ? -1 : 1));
bundle.generated = '2026-11-25T00:00:00.000Z';
bundle.synthetic = 'All data in this file is made up for the public demo. It is not real dealership data.';
fs.mkdirSync('data', { recursive: true });
fs.writeFileSync('data/demo.json', JSON.stringify(bundle));
console.log('data/demo.json:', bundle.snapshots[0].units.length, 'units,', bundle.history.length, 'purchases,', 'tiers', JSON.stringify(closed.week.tiers), 'run sheet', closed.week.runSheetCount, 'buys graded', closed.week.purchases.length);

// Model and seller normalization. Port of saa-scout-scripts/canon.py (2026-11-19). Keep the two in step.

export const norm = (s) => (s === null || s === undefined || (typeof s === 'number' && isNaN(s))) ? '' : String(s).replace(/\s+/g, ' ').trim().toUpperCase();

export const HIST_MAP = {
  'ACCORD': ['HONDA', 'ACCORD'], 'CR-V': ['HONDA', 'CR-V'], 'MDX': ['ACURA', 'MDX'], 'PILOT': ['HONDA', 'PILOT'],
  'HIGHLANDER': ['TOYOTA', 'HIGHLANDER'], 'F150': ['FORD', 'F-150'], 'GRAND CHEROKEE': ['JEEP', 'GRAND CHEROKEE'],
  'RANGE ROVER VELAR': ['LAND ROVER', 'RANGE ROVER VELAR'], 'GLC300W4': ['MERCEDES-BENZ', 'GLC'],
  'RAV4': ['TOYOTA', 'RAV4'], 'TACOMA': ['TOYOTA', 'TACOMA'], 'X3': ['BMW', 'X3'], 'TUCSON': ['HYUNDAI', 'TUCSON'],
  'Q7': ['AUDI', 'Q7'], 'QX55': ['INFINITI', 'QX55'], 'SANTA FE': ['HYUNDAI', 'SANTA FE'], 'X4': ['BMW', 'X4'],
  'OUTBACK': ['SUBARU', 'OUTBACK'], 'E350W4': ['MERCEDES-BENZ', 'E-CLASS'], 'EDGE': ['FORD', 'EDGE'],
  'CIVIC': ['HONDA', 'CIVIC'], 'SUBURBAN 1500': ['CHEVROLET', 'SUBURBAN'], '540': ['BMW', '5 SERIES'],
  'GLS450W4': ['MERCEDES-BENZ', 'GLS'], 'GX 460': ['LEXUS', 'GX'], 'GLA250W4': ['MERCEDES-BENZ', 'GLA'],
  'SILVERADO 1500': ['CHEVROLET', 'SILVERADO 1500'], 'GLE3504M': ['MERCEDES-BENZ', 'GLE'], 'JOURNEY': ['DODGE', 'JOURNEY'],
  'XTS': ['CADILLAC', 'XTS'], '328': ['BMW', '3 SERIES'], 'PALISADE': ['HYUNDAI', 'PALISADE'], 'ODYSSEY': ['HONDA', 'ODYSSEY'],
  'A7': ['AUDI', 'A7'], 'X5': ['BMW', 'X5'], 'TAHOE': ['CHEVROLET', 'TAHOE'], 'NX 200T': ['LEXUS', 'NX'],
  'C300W4': ['MERCEDES-BENZ', 'C-CLASS'], 'STELVIO': ['ALFA ROMEO', 'STELVIO'], 'DEFENDER': ['LAND ROVER', 'DEFENDER'],
  '640': ['BMW', '6 SERIES'], '1500': ['RAM', '1500'], 'ESCAPE': ['FORD', 'ESCAPE'], 'E550W4': ['MERCEDES-BENZ', 'E-CLASS'],
  'GL550W4': ['MERCEDES-BENZ', 'GLS'], 'SIERRA 1500': ['GMC', 'SIERRA 1500'], 'X7': ['BMW', 'X7'], 'X1': ['BMW', 'X1'],
  'ATLAS': ['VOLKSWAGEN', 'ATLAS'], 'RDX': ['ACURA', 'RDX'], 'ROGUE SPORT': ['NISSAN', 'ROGUE SPORT'],
  'RANGE ROVER SPORT': ['LAND ROVER', 'RANGE ROVER SPORT'], 'ROGUE': ['NISSAN', 'ROGUE'],
  'SANTA FE SPORT': ['HYUNDAI', 'SANTA FE SPORT'], '4RUNNER': ['TOYOTA', '4RUNNER'], 'ILX': ['ACURA', 'ILX'],
  'GLE43C4': ['MERCEDES-BENZ', 'GLE'], 'RANGE ROVER EVOQUE': ['LAND ROVER', 'RANGE ROVER EVOQUE'],
  'COMPASS': ['JEEP', 'COMPASS'], 'XT5': ['CADILLAC', 'XT5'], 'EXPLORER': ['FORD', 'EXPLORER'], 'AVALON': ['TOYOTA', 'AVALON'],
  'Q5': ['AUDI', 'Q5'], 'RANGE ROVER': ['LAND ROVER', 'RANGE ROVER'], 'SIENNA': ['TOYOTA', 'SIENNA'], '430': ['BMW', '4 SERIES'],
  'ALTIMA': ['NISSAN', 'ALTIMA'], 'XC90': ['VOLVO', 'XC90'], 'TLX': ['ACURA', 'TLX'], 'X6': ['BMW', 'X6'],
  'EXPEDITION': ['FORD', 'EXPEDITION'], 'CAMRY': ['TOYOTA', 'CAMRY'], 'E300W4': ['MERCEDES-BENZ', 'E-CLASS'],
  'ES 350': ['LEXUS', 'ES'], 'MKX': ['LINCOLN', 'MKX'], 'A6': ['AUDI', 'A6'], 'GLA2504W': ['MERCEDES-BENZ', 'GLA'],
  'CLA2504': ['MERCEDES-BENZ', 'CLA'], 'NX 300': ['LEXUS', 'NX'], 'RIDGELINE': ['HONDA', 'RIDGELINE'],
  'SEQUOIA': ['TOYOTA', 'SEQUOIA'], 'IS 200T': ['LEXUS', 'IS'], 'GLS63W4': ['MERCEDES-BENZ', 'GLS'], '435': ['BMW', '4 SERIES'],
  'MALIBU': ['CHEVROLET', 'MALIBU'], 'STINGER': ['KIA', 'STINGER'], 'SQ5': ['AUDI', 'SQ5'], 'RX 350': ['LEXUS', 'RX'],
  'CTS': ['CADILLAC', 'CTS'], 'MKC': ['LINCOLN', 'MKC'],
  'S4': ['AUDI', 'S4'], 'Q60': ['INFINITI', 'Q60'], 'RENEGADE': ['JEEP', 'RENEGADE'], 'XV CROSSTREK': ['SUBARU', 'CROSSTREK'],
  'A220W4': ['MERCEDES-BENZ', 'A-CLASS'],
  'IS 300': ['LEXUS', 'IS'], 'SPORTAGE': ['KIA', 'SPORTAGE'], 'RAV4 PRIME': ['TOYOTA', 'RAV4'],
  '320': ['BMW', '3 SERIES'], '528': ['BMW', '5 SERIES'], 'A8': ['AUDI', 'A8'],
};
const HIST_VARIANT = { 'GLE43C4': 'PERF', 'GLS63W4': 'PERF', 'E550W4': '', 'RAV4 PRIME': 'PHEV' };

function variant(m) {
  if (/\bPHEV\b|4XE\b|ENERGI|PRIME/.test(m)) return 'PHEV';
  if (/\bHYB\b|HYBRID|\bHEV\b|300H\b|250H\b/.test(m)) return 'HYBRID';
  return '';
}

const MULTI = ['GRAND CHEROKEE L', 'GRAND CHEROKEE', 'GRAND WAGONEER', 'GRAND CARAVAN', 'GRAND HIGHLANDER', 'GRAND MARQUIS',
  'SANTA FE SPORT', 'SANTA FE', 'SANTA CRUZ', 'ROGUE SPORT', 'SILVERADO 1500', 'SILVERADO 2500', 'SILVERADO 3500',
  'SIERRA 1500', 'SIERRA 2500', 'SIERRA 3500', 'SUBURBAN', 'YUKON XL', 'ATLAS CROSS SPORT', 'ACCORD CROSSTOUR',
  'BLAZER EV', 'EQUINOX EV', 'F150 LIGHTNING', 'KONA EV', 'BRONCO SPORT', 'TRANSIT CONNECT', 'ENCORE GX',
  'GOLF ALLTRACK', 'OUTLANDER SPORT', 'ECLIPSE CROSS', 'PRIUS PRIME', 'PRIUS V', 'COOPER COUNTRYMAN',
  'MODEL 3', 'GR SUPRA', 'XV CROSSTREK', 'GENESIS COUPE', 'WRANGLER', '1500 PROMASTER', '2500 PROMASTER',
  '3500 PROMASTER', 'PROMASTER CITY', 'EXPRESS CARGO', 'SAVANA CARGO', 'NV 200', 'VERSA NOTE', 'TOWN & COUNTRY',
  'IONIQ 5', 'CX-30', 'CX-50', 'CX-90'];

export function canonRun(make, model) {
  let mk = norm(make); let m = norm(model);
  let v = variant(m);
  if (mk === 'MERCEDES-BENZ') {
    const code = m.startsWith('MB') ? m.replace('MB', '') : m;
    const rules = [[/^C3\d\d/, 'C-CLASS'], [/^E\d{3}/, 'E-CLASS'], [/^GLA/, 'GLA'], [/^GLB/, 'GLB'],
      [/^GLC/, 'GLC'], [/^GLE/, 'GLE'], [/^ML/, 'GLE'], [/^GLS/, 'GLS'], [/^GL\d/, 'GLS'],
      [/^CLA/, 'CLA'], [/^A2/, 'A-CLASS'], [/^S\d/, 'S-CLASS'], [/^SL/, 'SL'], [/^CL\d/, 'CL'], [/^AMG/, 'AMG GT']];
    for (const [pat, b] of rules) {
      if (pat.test(code)) {
        if (/^[A-Z]+\d{2,3}(A|C)/.test(code) && !code.startsWith('CLA')) v = 'COUPE/CABRIO';
        if (/^GLE53|^GLE43|^GLS63/.test(code)) v = 'PERF';
        return [mk, b, v];
      }
    }
    return [mk, code.split(' ')[0], v];
  }
  if (mk === 'BMW') {
    if (m.startsWith('IX')) return [mk, 'IX', 'EV'];
    let mm = m.match(/^M?(\d)\d\d/);
    if (mm) return [mk, `${mm[1]} SERIES`, m.startsWith('M') ? 'PERF' : ''];
    mm = m.match(/^M(\d)/);
    if (mm) return [mk, `${mm[1]} SERIES`, 'PERF'];
    mm = m.match(/^(X\d)/);
    if (mm) return [mk, mm[1], /M\d\dI/.test(m) ? 'PERF' : ''];
    return [mk, m.split(' ')[0], v];
  }
  if (mk === 'LEXUS') {
    const mm = m.match(/\b(NX|RX|ES|GX|IS|GS|UX|LX|LS)[ -]?\d/);
    if (mm) return [mk, mm[1], v];
    return [mk, m.split(' ')[0], v];
  }
  if (mk === 'LAND ROVER') {
    for (const b of ['RANGE ROVER VELAR', 'RANGE ROVER SPORT', 'RANGE ROVER EVOQUE', 'RANGE ROVER', 'DISCOVERY SPORT', 'DISCOVERY', 'DEFENDER', 'LR4']) {
      if (m.startsWith(b)) return [mk, b, v];
    }
  }
  if (mk === 'DODGE' && m.startsWith('RAM ')) { mk = 'RAM'; m = m.slice(4); }
  for (const b of MULTI) {
    if (m === b || m.startsWith(b + ' ')) {
      let base = b;
      if (b === 'F150 LIGHTNING') return [mk, 'F-150 LIGHTNING', 'EV'];
      if (['BLAZER EV', 'EQUINOX EV', 'KONA EV', 'IONIQ 5'].includes(b)) return [mk, b, 'EV'];
      if (b === 'XV CROSSTREK') base = 'CROSSTREK';
      if (b.endsWith('PROMASTER')) base = 'PROMASTER';
      return [mk, base, v];
    }
  }
  let tok = m ? m.split(' ')[0] : '';
  if (mk === 'FORD' && tok === 'F150') return [mk, 'F-150', m.includes('RAPTOR') ? 'PERF' : ''];
  if (mk === 'ACURA' && tok === 'MDX' && m.includes('TYPE S')) return [mk, 'MDX', 'PERF'];
  if (mk === 'HONDA' && tok === 'CIVIC' && /\bSI\b|TYPE R/.test(m)) return [mk, 'CIVIC', 'PERF'];
  if (mk === 'AUDI' && tok === 'ALL-NEW') tok = m.split(' ')[1];
  if (mk === 'CHEVROLET' && (tok === 'G1500' || tok === 'G2500')) tok = 'EXPRESS CARGO';
  if (['CADILLAC', 'HYUNDAI', 'KIA', 'NISSAN', 'FORD', 'CHEVROLET', 'HONDA', 'TOYOTA'].includes(mk) &&
      ['LYRIQ', 'EV6', 'EV9', 'ARIYA', 'LEAF', 'BOLT', 'PROLOGUE'].includes(tok)) return [mk, tok, 'EV'];
  if (mk === 'CHEVROLET' && tok === 'VOLT') return [mk, tok, 'PHEV'];
  return [mk, tok, v];
}

const INV_MAP = {
  'ACCORD SEDAN': 'ACCORD', 'TACOMA 4WD': 'TACOMA', 'TUNDRA 2WD TRUCK': 'TUNDRA', 'CTS SEDAN': 'CTS', 'ATS SEDAN': 'ATS',
  'CIVIC HATCHBACK': 'CIVIC', 'NX 200T': 'NX', 'RX 350': 'RX', 'C-CLASS': 'C-CLASS', 'E-CLASS': 'E-CLASS', 'CLA-CLASS': 'CLA',
  'M-CLASS': 'GLE', 'GL': 'GLS', '3 SERIES GRAN TURISMO': '3 SERIES', '5 SERIES GRAN TURISMO': '5 SERIES', 'F-150': 'F-150',
  'ES 350': 'ES', 'GX 460': 'GX',
};
export function canonInv(make, model, trim = '') {
  const mk = norm(make); const m = norm(model);
  const v = variant(norm(trim) + ' ' + m);
  if (mk === 'LEXUS') {
    const mm = m.match(/^(NX|RX|ES|GX|IS|GS|UX|LX|LS)\b/);
    if (mm) return [mk, mm[1], v];
  }
  if (m === 'ACCORD COUPE') return [mk, 'ACCORD', 'COUPE/CABRIO'];
  if (m === 'XV CROSSTREK') return [mk, 'CROSSTREK', v];
  return [mk, INV_MAP[m] ?? m, v];
}

export const normSeller = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9&/ -]/g, '').replace(/\s+/g, ' ').trim();

// Historical auction codes. Unknown codes (any new dealership) fall back to the VIN's make from the run lists and the
// run-list model rules, and are reported as data-quality notes instead of failing.
export function canonHist(code, wmiMake) {
  const m = norm(code);
  if (HIST_MAP[m]) return [...HIST_MAP[m], HIST_VARIANT[m] ?? '', true];
  if (wmiMake) { const [mk, b, v] = canonRun(wmiMake, m); return [mk, b, v, false]; }
  const tok = m.split(' ')[0];
  return ['UNKNOWN', tok || m, variant(m), false];
}

export const FAMILY = { 'JEEP|GRAND CHEROKEE L': ['JEEP|GRAND CHEROKEE', 0.5], 'VOLKSWAGEN|ATLAS CROSS SPORT': ['VOLKSWAGEN|ATLAS', 0.5] };

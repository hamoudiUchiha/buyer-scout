"""Model normalization shared by all three datasets.
canon(make, model) -> (MAKE, BASE, VARIANT) where VARIANT is '' or a short tag
(HYBRID, PHEV, EV, PERF, COUPE, CABRIO) for body/powertrain variants of the same line."""
import re

def norm(s):
    if s is None or (isinstance(s, float) and s != s): return ''  # None / NaN
    return re.sub(r'\s+', ' ', str(s)).strip().upper()

MAKE_ALIASES = {'MERCEDES-BENZ': 'MERCEDES-BENZ', 'INFINITI': 'INFINITI', 'LAND ROVER': 'LAND ROVER'}

# Historical auction model codes -> (MAKE, BASE). Make here is inferred from the model name
# (each code is unique to one make in the run list / inventory); VIN-last-6 matches override it.
HIST_MAP = {
 'ACCORD':('HONDA','ACCORD'),'CR-V':('HONDA','CR-V'),'MDX':('ACURA','MDX'),'PILOT':('HONDA','PILOT'),
 'HIGHLANDER':('TOYOTA','HIGHLANDER'),'F150':('FORD','F-150'),'GRAND CHEROKEE':('JEEP','GRAND CHEROKEE'),
 'RANGE ROVER VELAR':('LAND ROVER','RANGE ROVER VELAR'),'GLC300W4':('MERCEDES-BENZ','GLC'),
 'RAV4':('TOYOTA','RAV4'),'TACOMA':('TOYOTA','TACOMA'),'X3':('BMW','X3'),'TUCSON':('HYUNDAI','TUCSON'),
 'Q7':('AUDI','Q7'),'QX55':('INFINITI','QX55'),'SANTA FE':('HYUNDAI','SANTA FE'),'X4':('BMW','X4'),
 'OUTBACK':('SUBARU','OUTBACK'),'E350W4':('MERCEDES-BENZ','E-CLASS'),'EDGE':('FORD','EDGE'),
 'CIVIC':('HONDA','CIVIC'),'SUBURBAN 1500':('CHEVROLET','SUBURBAN'),'540':('BMW','5 SERIES'),
 'GLS450W4':('MERCEDES-BENZ','GLS'),'GX 460':('LEXUS','GX'),'GLA250W4':('MERCEDES-BENZ','GLA'),
 'SILVERADO 1500':('CHEVROLET','SILVERADO 1500'),'GLE3504M':('MERCEDES-BENZ','GLE'),'JOURNEY':('DODGE','JOURNEY'),
 'XTS':('CADILLAC','XTS'),'328':('BMW','3 SERIES'),'PALISADE':('HYUNDAI','PALISADE'),'ODYSSEY':('HONDA','ODYSSEY'),
 'A7':('AUDI','A7'),'X5':('BMW','X5'),'TAHOE':('CHEVROLET','TAHOE'),'NX 200T':('LEXUS','NX'),
 'C300W4':('MERCEDES-BENZ','C-CLASS'),'STELVIO':('ALFA ROMEO','STELVIO'),'DEFENDER':('LAND ROVER','DEFENDER'),
 '640':('BMW','6 SERIES'),'1500':('RAM','1500'),'ESCAPE':('FORD','ESCAPE'),'E550W4':('MERCEDES-BENZ','E-CLASS'),
 'GL550W4':('MERCEDES-BENZ','GLS'),'SIERRA 1500':('GMC','SIERRA 1500'),'X7':('BMW','X7'),'X1':('BMW','X1'),
 'ATLAS':('VOLKSWAGEN','ATLAS'),'RDX':('ACURA','RDX'),'ROGUE SPORT':('NISSAN','ROGUE SPORT'),
 'RANGE ROVER SPORT':('LAND ROVER','RANGE ROVER SPORT'),'ROGUE':('NISSAN','ROGUE'),
 'SANTA FE SPORT':('HYUNDAI','SANTA FE SPORT'),'4RUNNER':('TOYOTA','4RUNNER'),'ILX':('ACURA','ILX'),
 'GLE43C4':('MERCEDES-BENZ','GLE'),'RANGE ROVER EVOQUE':('LAND ROVER','RANGE ROVER EVOQUE'),
 'COMPASS':('JEEP','COMPASS'),'XT5':('CADILLAC','XT5'),'EXPLORER':('FORD','EXPLORER'),'AVALON':('TOYOTA','AVALON'),
 'Q5':('AUDI','Q5'),'RANGE ROVER':('LAND ROVER','RANGE ROVER'),'SIENNA':('TOYOTA','SIENNA'),'430':('BMW','4 SERIES'),'440':('BMW','4 SERIES'),'ACADIA':('GMC','ACADIA'),
 'ALTIMA':('NISSAN','ALTIMA'),'XC90':('VOLVO','XC90'),'TLX':('ACURA','TLX'),'X6':('BMW','X6'),
 'EXPEDITION':('FORD','EXPEDITION'),'CAMRY':('TOYOTA','CAMRY'),'E300W4':('MERCEDES-BENZ','E-CLASS'),
 'ES 350':('LEXUS','ES'),'MKX':('LINCOLN','MKX'),'A6':('AUDI','A6'),'GLA2504W':('MERCEDES-BENZ','GLA'),
 'CLA2504':('MERCEDES-BENZ','CLA'),'NX 300':('LEXUS','NX'),'RIDGELINE':('HONDA','RIDGELINE'),
 'SEQUOIA':('TOYOTA','SEQUOIA'),'IS 200T':('LEXUS','IS'),'GLS63W4':('MERCEDES-BENZ','GLS'),'435':('BMW','4 SERIES'),
 'MALIBU':('CHEVROLET','MALIBU'),'STINGER':('KIA','STINGER'),'SQ5':('AUDI','SQ5'),'RX 350':('LEXUS','RX'),
 'CTS':('CADILLAC','CTS'),'MKC':('LINCOLN','MKC'),
 # added 2026-10-14 for the Oct 7 purchases file
 'S4':('AUDI','S4'),'Q60':('INFINITI','Q60'),'RENEGADE':('JEEP','RENEGADE'),'XV CROSSTREK':('SUBARU','CROSSTREK'),
 'A220W4':('MERCEDES-BENZ','A-CLASS'),
 # added 2026-10-28 for the Week 4 purchase file
 'IS 300':('LEXUS','IS'),'IS 250':('LEXUS','IS'),'CROSSTREK':('SUBARU','CROSSTREK'),'CHEROKEE':('JEEP','CHEROKEE'),'SPORTAGE':('KIA','SPORTAGE'),'RAV4 PRIME':('TOYOTA','RAV4'),
 # added 2026-11-19 for the Nov 18 purchase file
 '320':('BMW','3 SERIES'),'528':('BMW','5 SERIES'),'A8':('AUDI','A8'),
}
# Historical variants (performance/coupe) worth tagging
HIST_VARIANT = {'GLE43C4':'PERF','GLS63W4':'PERF','E550W4':'','RAV4 PRIME':'PHEV'}

def _variant(m):
    if re.search(r'\bPHEV\b|4XE\b|ENERGI|PRIME', m): return 'PHEV'
    if re.search(r'\bHYB\b|HYBRID|\bHEV\b|300H\b|250H\b', m): return 'HYBRID'
    return ''

def canon_run(make, model):
    mk = norm(make); m = norm(model)
    v = _variant(m)
    if mk == 'MERCEDES-BENZ':
        code = m.replace('MB', '', 1) if m.startswith('MB') else m
        rules = [(r'^C3\d\d', 'C-CLASS'), (r'^E\d{3}', 'E-CLASS'), (r'^GLA', 'GLA'), (r'^GLB', 'GLB'),
                 (r'^GLC', 'GLC'), (r'^GLE', 'GLE'), (r'^ML', 'GLE'), (r'^GLS', 'GLS'), (r'^GL\d', 'GLS'),
                 (r'^CLA', 'CLA'), (r'^A2', 'A-CLASS'), (r'^S\d', 'S-CLASS'), (r'^SL', 'SL'), (r'^CL\d', 'CL'),
                 (r'^AMG', 'AMG GT')]
        for pat, b in rules:
            if re.match(pat, code):
                if re.match(r'^[A-Z]+\d{2,3}(A|C)', code) and not code.startswith('CLA'): v = 'COUPE/CABRIO'
                if re.match(r'^GLE53|^GLE43|^GLS63', code): v = 'PERF'
                return mk, b, v
        return mk, code.split()[0], v
    if mk == 'BMW':
        if m.startswith('IX'): return mk, 'IX', 'EV'
        mm = re.match(r'^M?(\d)\d\d', m)
        if mm:
            return mk, f'{mm.group(1)} SERIES', ('PERF' if m.startswith('M') else '')
        mm = re.match(r'^M(\d)', m)
        if mm: return mk, f'{mm.group(1)} SERIES', 'PERF'
        mm = re.match(r'^(X\d)', m)
        if mm: return mk, mm.group(1), ('PERF' if re.search(r'M\d\dI', m) else '')
        return mk, m.split()[0], v
    if mk == 'LEXUS':
        mm = re.search(r'\b(NX|RX|ES|GX|IS|GS|UX|LX|LS)[ -]?\d', m)
        if mm: return mk, mm.group(1), v
        return mk, m.split()[0], v
    if mk in ('LAND ROVER',):
        for b in ['RANGE ROVER VELAR', 'RANGE ROVER SPORT', 'RANGE ROVER EVOQUE', 'RANGE ROVER', 'DISCOVERY SPORT', 'DISCOVERY', 'DEFENDER', 'LR4']:
            if m.startswith(b): return mk, b, v
    if mk == 'DODGE' and m.startswith('RAM '):
        mk = 'RAM'; m = m[4:]
    multi = ['GRAND CHEROKEE L', 'GRAND CHEROKEE', 'GRAND WAGONEER', 'GRAND CARAVAN', 'GRAND HIGHLANDER', 'GRAND MARQUIS',
             'SANTA FE SPORT', 'SANTA FE', 'SANTA CRUZ', 'ROGUE SPORT', 'SILVERADO 1500', 'SILVERADO 2500', 'SILVERADO 3500',
             'SIERRA 1500', 'SIERRA 2500', 'SIERRA 3500', 'SUBURBAN', 'YUKON XL', 'ATLAS CROSS SPORT', 'ACCORD CROSSTOUR',
             'BLAZER EV', 'EQUINOX EV', 'F150 LIGHTNING', 'KONA EV', 'BRONCO SPORT', 'TRANSIT CONNECT', 'ENCORE GX',
             'GOLF ALLTRACK', 'OUTLANDER SPORT', 'ECLIPSE CROSS', 'PRIUS PRIME', 'PRIUS V', 'COOPER COUNTRYMAN',
             'MODEL 3', 'GR SUPRA', 'XV CROSSTREK', 'GENESIS COUPE', 'WRANGLER', '1500 PROMASTER', '2500 PROMASTER',
             '3500 PROMASTER', 'PROMASTER CITY', 'EXPRESS CARGO', 'SAVANA CARGO', 'NV 200', 'VERSA NOTE', 'TOWN & COUNTRY',
             'IONIQ 5', 'CX-30', 'CX-50', 'CX-90']
    for b in multi:
        if m == b or m.startswith(b + ' '):
            base = b
            if b == 'F150 LIGHTNING': return mk, 'F-150 LIGHTNING', 'EV'
            if b in ('BLAZER EV', 'EQUINOX EV', 'KONA EV', 'IONIQ 5'): return mk, b, 'EV'
            if b == 'XV CROSSTREK': base = 'CROSSTREK'
            if b.endswith('PROMASTER'): base = 'PROMASTER'
            return mk, base, v
    tok = m.split()[0] if m else ''
    if mk == 'FORD' and tok == 'F150':
        return mk, 'F-150', ('PERF' if 'RAPTOR' in m else '')
    if mk == 'ACURA' and tok == 'MDX' and 'TYPE S' in m: return mk, 'MDX', 'PERF'
    if mk == 'HONDA' and tok == 'CIVIC' and re.search(r'\bSI\b|TYPE R', m): return mk, 'CIVIC', 'PERF'
    if mk == 'AUDI' and tok == 'ALL-NEW': tok = m.split()[1]
    if mk == 'CHEVROLET' and tok in ('G1500', 'G2500'): tok = 'EXPRESS CARGO'
    if mk in ('CADILLAC','HYUNDAI','KIA','NISSAN','FORD','CHEVROLET','HONDA','TOYOTA') and tok in ('LYRIQ','EV6','EV9','ARIYA','LEAF','BOLT','PROLOGUE'):
        return mk, tok, 'EV'
    if mk == 'CHEVROLET' and tok == 'VOLT': return mk, tok, 'PHEV'
    return mk, tok, v

INV_MAP = {
 'ACCORD SEDAN':'ACCORD','TACOMA 4WD':'TACOMA','TUNDRA 2WD TRUCK':'TUNDRA','CTS SEDAN':'CTS','ATS SEDAN':'ATS',
 'CIVIC HATCHBACK':'CIVIC','NX 200T':'NX','RX 350':'RX','C-CLASS':'C-CLASS','E-CLASS':'E-CLASS','CLA-CLASS':'CLA',
 'M-CLASS':'GLE','GL':'GLS','3 SERIES GRAN TURISMO':'3 SERIES','5 SERIES GRAN TURISMO':'5 SERIES','F-150':'F-150',
 'ES 350':'ES','GX 460':'GX',
}
def canon_inv(make, model, trim=''):
    mk = norm(make); m = norm(model)
    v = _variant(norm(trim) + ' ' + m)
    if mk == 'LEXUS':
        mm = re.match(r'^(NX|RX|ES|GX|IS|GS|UX|LX|LS)\b', m)
        if mm: return mk, mm.group(1), v
    if m == 'ACCORD COUPE': return mk, 'ACCORD', 'COUPE/CABRIO'
    if m == 'XV CROSSTREK': return mk, 'CROSSTREK', v
    base = INV_MAP.get(m, m)
    return mk, base, v

def norm_seller(s):
    """Seller/Source key: uppercase, punctuation dropped, whitespace collapsed.
    Merges spellings such as 'ACME MOTORS INC' and 'ACME MOTORS INC.'."""
    return re.sub(r'\s+', ' ', re.sub(r"[^A-Z0-9&/ -]", '', str(s or '').upper())).strip()

def canon_hist(model):
    m = norm(model)
    mk, base = HIST_MAP[m]
    return mk, base, HIST_VARIANT.get(m, '')

# Family links: partial credit (weight) when no exact base history exists
FAMILY = {('JEEP', 'GRAND CHEROKEE L'): (('JEEP', 'GRAND CHEROKEE'), 0.5),
          ('VOLKSWAGEN', 'ATLAS CROSS SPORT'): (('VOLKSWAGEN', 'ATLAS'), 0.5)}

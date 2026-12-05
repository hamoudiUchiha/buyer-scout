"""Fabricated sample dealership for demos of onboarding and the weekly cycle.

Everything here is invented: the dealership, the sellers, the VINs, the prices and the stock numbers.
The files use the same columns as the real auction and inventory exports so the app recognizes them.
Output: sample/*.csv (published with the app).
"""
import csv, os, random, datetime as dt

random.seed(20261125)
OUT = os.path.join(os.path.dirname(__file__), '..', 'sample')
os.makedirs(OUT, exist_ok=True)

REPORT = dt.date(2026, 11, 24)
AUCTION = dt.date(2026, 11, 25)
VIN_CH = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789'

# make, history code, run-list model, inventory model, trims, WMIs, years, price range
MODELS = [
    ('TOYOTA', 'RAV4', 'RAV4', 'RAV4', ['LE', 'XLE', 'XLE Premium', 'Adventure'], ['2T3', 'JTM'], (2016, 2022), (14000, 26000), 9),
    ('TOYOTA', 'HIGHLANDER', 'HIGHLANDER', 'Highlander', ['LE', 'XLE', 'Limited'], ['5TD'], (2015, 2021), (16000, 30000), 7),
    ('TOYOTA', 'CAMRY', 'CAMRY', 'Camry', ['LE', 'SE', 'XSE'], ['4T1'], (2016, 2022), (11000, 21000), 5),
    ('TOYOTA', 'TACOMA', 'TACOMA', 'Tacoma', ['SR5', 'TRD Sport', 'TRD Off-Road'], ['3TM', '5TF'], (2015, 2021), (19000, 31000), 6),
    ('HONDA', 'CR-V', 'CR-V', 'CR-V', ['EX', 'EX-L', 'Touring'], ['2HK', '5J6', '7FA'], (2016, 2022), (13000, 25000), 9),
    ('HONDA', 'PILOT', 'PILOT', 'Pilot', ['EX', 'EX-L', 'Touring'], ['5FN'], (2016, 2021), (15000, 28000), 6),
    ('HONDA', 'ACCORD', 'ACCORD', 'Accord', ['LX', 'Sport', 'EX-L'], ['1HG'], (2016, 2022), (12000, 22000), 4),
    ('FORD', 'F150', 'F-150', 'F-150', ['XL', 'XLT', 'Lariat'], ['1FT'], (2015, 2021), (17000, 32000), 6),
    ('FORD', 'EXPLORER', 'EXPLORER', 'Explorer', ['XLT', 'Limited'], ['1FM'], (2016, 2021), (13000, 26000), 3),
    ('SUBARU', 'OUTBACK', 'OUTBACK', 'Outback', ['Premium', 'Limited'], ['4S4'], (2016, 2022), (12000, 24000), 4),
    ('JEEP', 'GRAND CHEROKEE', 'GRAND CHEROKEE', 'Grand Cherokee', ['Laredo', 'Limited', 'Overland'], ['1C4'], (2015, 2021), (14000, 27000), 4),
    ('LEXUS', 'RX 350', 'RX 350', 'RX', ['Premium', 'F Sport'], ['2T2', 'JTJ'], (2015, 2020), (19000, 32000), 2),
    ('TOYOTA', '4RUNNER', '4RUNNER', '4Runner', ['SR5', 'TRD Off-Road'], ['JTE'], (2015, 2021), (22000, 34000), 2),
    ('HYUNDAI', 'SANTA FE', 'SANTA FE', 'Santa Fe', ['SEL', 'Limited'], ['5NM'], (2017, 2022), (12000, 22000), 1),
    ('NISSAN', 'ROGUE', 'ROGUE', 'Rogue', ['SV', 'SL'], ['5N1', 'JN8'], (2017, 2022), (10000, 19000), 1),
]
FILLER = [('CHEVROLET', 'EQUINOX', ['LT', 'Premier'], '2GN'), ('CHEVROLET', 'MALIBU', ['LT'], '1G1'), ('KIA', 'SORENTO', ['LX', 'EX'], '5XY'),
          ('KIA', 'SPORTAGE', ['LX', 'EX'], 'KND'), ('MAZDA', 'CX-5', ['Touring', 'Grand Touring'], 'JM3'), ('BMW', 'X5', ['XDRIVE40I'], '5UX'),
          ('BMW', 'X3', ['XDRIVE30I'], '5UX'), ('MERCEDES-BENZ', 'GLC300W4', [''], 'WDC'), ('AUDI', 'Q5', ['PREMIUM PLUS'], 'WA1'),
          ('NISSAN', 'ALTIMA', ['2.5 SV'], '1N4'), ('VOLKSWAGEN', 'TIGUAN', ['SE'], '3VV'), ('DODGE', 'DURANGO', ['GT'], '1C4'),
          ('CHEVROLET', 'SILVERADO 1500', ['LT'], '3GC'), ('GMC', 'ACADIA', ['SLE'], '1GK'), ('RAM', '1500', ['BIG HORN'], '1C6'),
          ('HYUNDAI', 'ELANTRA', ['SEL'], '5NP'), ('VOLVO', 'XC90', ['T6 MOMENTUM'], 'YV4'), ('ACURA', 'MDX', ['SH-AWD'], '5J8'),
          ('LINCOLN', 'NAUTILUS', ['RESERVE'], '2LM'), ('CADILLAC', 'XT5', ['LUXURY'], '1GY'), ('INFINITI', 'QX60', ['PURE'], '5N1')]

RECURRING = [('LAKESHORE TOYOTA', 10), ('HILLCREST HONDA', 9), ('NORTHGATE FORD', 6), ('BAYVIEW SUBARU', 4), ('SUMMIT AUTO GROUP', 5),
             ('PINECREST LEASE RETURNS', 4), ('RIVERBEND TOYOTA', 5), ('MAPLE RIDGE HONDA', 3)]
ONE_OFF = [f'{a} {b}' for a in ['CEDAR', 'GRANITE', 'WILLOW', 'HARBOR', 'MEADOW', 'IRON', 'SILVER', 'BIRCH', 'FALCON', 'CANYON', 'PRAIRIE', 'COASTAL']
           for b in ['MOTORS', 'AUTO SALES', 'CHEVROLET', 'NISSAN', 'KIA', 'FLEET']]
random.shuffle(ONE_OFF)

def vin(wmi, year):
    yc = 'FGHJKLMNPRSTV'[year - 2015] if 2015 <= year <= 2027 else 'L'
    body = ''.join(random.choice(VIN_CH) for _ in range(5))
    return wmi + body + random.choice('0123456789X') + yc + random.choice(VIN_CH) + ''.join(random.choice('0123456789') for _ in range(6))

def pick_weighted(items):
    tot = sum(w for _, w in items); r = random.uniform(0, tot)
    for it, w in items:
        r -= w
        if r <= 0: return it
    return items[-1][0]

# ---------------- purchase history ----------------
dates = []
d = dt.date(2026, 7, 8)
while d <= dt.date(2026, 11, 18):
    if d not in (dt.date(2026, 9, 2), dt.date(2026, 10, 21)):  # two missing weeks, to show the data-gap check
        dates.append(d)
    d += dt.timedelta(days=7)

hist = []
used_vins = set()
seller_models = {}  # each recurring seller leans to a few models
for s, _ in RECURRING:
    seller_models[s] = random.sample(range(len(MODELS)), 4)
for d in dates:
    for _ in range(random.randint(5, 10)):
        if random.random() < 0.82:
            s = pick_weighted(RECURRING)
            mi = random.choice(seller_models[s]) if random.random() < 0.65 else pick_weighted([(i, m[8]) for i, m in enumerate(MODELS)])
        else:
            s = random.choice(ONE_OFF[:14])
            mi = pick_weighted([(i, m[8]) for i, m in enumerate(MODELS)])
        mk, code, _, _, trims, wmis, yrs, pr, _ = MODELS[mi]
        y = random.randint(*yrs)
        miles = int(max(18000, random.gauss(16000 * (2026 - y) * 0.75, 18000)))
        v = vin(random.choice(wmis), y)
        price = round(random.uniform(*pr) * (1.0 - min(0.35, miles / 600000)) / 50) * 50
        hist.append(dict(seller=s, date=d, lane=random.choice([3, 4, 6, 7, 9, 11]), lot=random.randint(1, 160), year=y, code=code, miles=miles, vin=v, price=price, mi=mi, trim=random.choice(trims)))

with open(os.path.join(OUT, 'sample-purchase-history.csv'), 'w', newline='') as f:
    w = csv.writer(f); w.writerow(['Dealership', 'Auction Date', 'Lane/Lot', 'Year', 'Model', 'Miles', 'Vin', 'Sale Price'])
    for h in hist: w.writerow([h['seller'], h['date'].isoformat(), f"{h['lane']}/{h['lot']}", h['year'], h['code'], h['miles'], h['vin'], h['price']])

# ---------------- inventory report ----------------
inv = []
stock_no = 41000
for h in hist:
    age = (REPORT - h['date']).days
    keep = 0.92 if age < 30 else 0.6 if age < 60 else 0.3 if age < 100 else 0.12
    if random.random() > keep: continue
    mk, code, _, invm, *_ = MODELS[h['mi']]
    stock_no += random.randint(1, 9)
    buyer = random.choice(['R', 'R', 'J'])
    cost = h['price']; rep = random.choice([0, 0, 350, 600, 900, 1400])
    inv.append(dict(year=h['year'], make=mk.title() if mk != 'BMW' else mk, model=invm, trim=h['trim'], miles=h['miles'] + random.randint(5, 200), stock=f'{buyer}-{stock_no}', vin=h['vin'], age=age, cost=cost, rep=rep, internet=round((cost + rep) * random.uniform(1.12, 1.3) / 100) * 100 - 5, pdate=h['date']))
# slow movers: pile up a few Highlanders and Explorers so the aging warning has something to say
for _ in range(4):
    mi = random.choice([1, 8]); mk, code, _, invm, trims, wmis, yrs, pr, _ = MODELS[mi]
    y = random.randint(*yrs); age = random.randint(120, 210); stock_no += 3
    c = round(random.uniform(*pr) / 50) * 50
    inv.append(dict(year=y, make=mk.title(), model=invm, trim=random.choice(trims), miles=random.randint(70000, 130000), stock=f'R-{stock_no}', vin=vin(random.choice(wmis), y), age=age, cost=c, rep=800, internet=round(c * 1.2 / 100) * 100 - 5, pdate=REPORT - dt.timedelta(days=age)))
# trade-ins with no auction history
for _ in range(8):
    mk, model, trims, wmi = random.choice(FILLER); y = random.randint(2014, 2021); age = random.randint(3, 90); stock_no += 2
    c = random.randint(6000, 18000)
    inv.append(dict(year=y, make=mk.title() if len(mk) > 4 else mk, model=model.title() if len(model) > 3 else model, trim=random.choice(trims).title(), miles=random.randint(40000, 150000), stock=f'J-{stock_no}', vin=vin(wmi, y), age=age, cost=c, rep=500, internet=round(c * 1.25 / 100) * 100 - 5, pdate=REPORT - dt.timedelta(days=age)))
# two duplicate internal records the dealer wants excluded (prefix RRR)
for u in random.sample(inv, 2):
    inv.append(dict(u, stock='RRR-' + u['stock'][2:]))
random.shuffle(inv)
cols = ['Count', 'Year', 'Make', 'Model', 'Trim', 'Color', 'Mileage', 'Transmission', 'Stock #', 'Vin', 'Vin - Last 6', 'Age', 'Purchase Price', 'Repairs', 'Internet Price', 'Purchase Date']
with open(os.path.join(OUT, 'sample-inventory.csv'), 'w', newline='') as f:
    w = csv.writer(f); w.writerow(cols)
    for i, u in enumerate(inv, 1):
        w.writerow([i, u['year'], u['make'], u['model'], u['trim'], random.choice(['White', 'Black', 'Silver', 'Gray', 'Blue', 'Red']), u['miles'], 'Automatic', u['stock'], u['vin'], u['vin'][-6:], u['age'], f"{u['cost']:.2f}", f"{u['rep']:.2f}", f"{u['internet']:.2f}", u['pdate'].strftime('%m/%d/%Y')])

# ---------------- run list for the next auction ----------------
run = []
lanes = list(range(1, 15))
def run_car(mk, model, wmi, y, seller, saved=False):
    miles = int(max(9000, random.gauss(15000 * (2026 - y) * 0.8, 20000)))
    return dict(vin=vin(wmi, y), year=y, make=mk, model=model, miles=miles, color=random.choice(['WHITE', 'BLACK', 'SILVER', 'GRAY', 'BLUE', 'RED']),
                engine=random.choice(['4G', '6G']), trans='A', seller=seller, drive=random.choice(['AWD', '4WD', 'FWD']), lane=random.choice(lanes),
                lot=0, grade=round(random.uniform(1.8, 4.6), 1), saved='Yes' if saved else '')
for _ in range(70):  # cars the dealer historically buys, from sellers it knows
    mi = pick_weighted([(i, m[8]) for i, m in enumerate(MODELS)]); mk, code, rm, _, trims, wmis, yrs, *_ = MODELS[mi]
    s = pick_weighted(RECURRING) if random.random() < 0.7 else random.choice(ONE_OFF)
    run.append(run_car(mk, f'{rm} {random.choice(trims).upper()}'.strip(), random.choice(wmis), random.randint(yrs[0] - 1, yrs[1] + 1), s))
for _ in range(470):  # everything else
    mk, model, trims, wmi = random.choice(FILLER)
    rm = model if mk != 'MERCEDES-BENZ' else 'GLC300W4'
    run.append(run_car(mk, f'{rm} {random.choice(trims)}'.strip(), wmi, random.randint(2013, 2023), random.choice(ONE_OFF + [s for s, _ in RECURRING])))
for c in random.sample(run[:70], 4): c['saved'] = 'Yes'
for c in random.sample(run[70:], 2): c['saved'] = 'Yes'
by_lane = {}
for c in run:
    by_lane.setdefault(c['lane'], []).append(c)
for ln, cs in by_lane.items():
    for i, c in enumerate(cs, 1): c['lot'] = i
with open(os.path.join(OUT, 'sample-run-list-2026-11-25.csv'), 'w', newline='') as f:
    w = csv.writer(f); w.writerow(['VIN', 'Year', 'Make', 'Model', 'Mileage', 'Color', 'Engine', 'Transmission', 'Seller', 'Drive', 'Lane', 'Lot', 'Condition Grade', 'Notes', 'Proxy Amount', 'Saved', 'Alert', 'Flag Fence'])
    for c in sorted(run, key=lambda c: (c['lane'], c['lot'])):
        w.writerow([c['vin'], c['year'], c['make'], c['model'], c['miles'], c['color'], c['engine'], c['trans'], c['seller'], c['drive'], c['lane'], c['lot'], c['grade'], '', '', c['saved'], '', ''])

# ---------------- what the dealer actually bought (for grading) ----------------
fits = [c for c in run[:70] if c['seller'] in dict(RECURRING)]
buys = random.sample(fits, 5) + [c for c in run if c['saved']][:1] + random.sample(run[70:], 1)
CODE = {m[2]: m[1] for m in MODELS}
with open(os.path.join(OUT, 'sample-purchases-2026-11-25.csv'), 'w', newline='') as f:
    w = csv.writer(f); w.writerow(['Dealership', 'Auction Date', 'Lane/Lot', 'Year', 'Model', 'Miles', 'Vin', 'Sale Price'])
    for c in buys:
        base = c['model'].split(' ')[0] if c['model'].split(' ')[0] in CODE else ' '.join(c['model'].split(' ')[:2])
        code = CODE.get(base, CODE.get(' '.join(c['model'].split(' ')[:2]), c['model'].split(' ')[0]))
        w.writerow([c['seller'], AUCTION.isoformat(), f"{c['lane']}/{c['lot']}", c['year'], code, c['miles'], c['vin'], random.randint(11000, 27000)])
    # one buy that was not in the run-list file
    mi = 0; mk, code, *_ = MODELS[mi]
    w.writerow(['LAKESHORE TOYOTA', AUCTION.isoformat(), '15/4', 2019, code, 61234, vin('2T3', 2019), 19800])

print('history', len(hist), 'dates', len(dates), 'inventory', len(inv), 'run', len(run), 'buys', len(buys) + 1)

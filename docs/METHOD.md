# Scoring method (v2.4)

The scout scores every car on the auction's run list against one dealership's own history. It is plain, deterministic
code (`scoring/engine.py`, ported to `app/src/engine.js`); no AI model is involved in the scores. Claude wrote and
revised the code, and every rule change below was approved by a person after a graded week.

## Inputs

| File | Columns used |
|---|---|
| Run list (the coming sale) | VIN, Year, Make, Model, Mileage, Seller, Lane, Lot, Condition Grade, Notes, Saved |
| Purchase history (the dealer's past buys at this auction) | Seller ("Dealership"), Auction Date, Lane/Lot, Year, Model, Miles, VIN, Sale Price |
| Inventory report (today's lot) | Stock #, Year, Make, Model, Mileage, VIN, Age (days in stock), Purchase Price, Repairs, Internet Price |

Cleaning: model names are normalized across the three files (`F150`, `F-150 LARIAT` → Ford F-150), seller names are
normalized, and duplicate/internal inventory records (stock numbers starting with the dealer's duplicate prefixes) are
dropped so a car is never counted twice.

## Profiles built each week

1. **Buying profile**: per model, how many purchases, on how many distinct auction dates, typical years, median miles, most recent buy.
2. **Seller profile**: per seller, purchases, distinct dates, last purchase, and which models came from that seller.
   - PREFERRED = bought from on 3+ different dates; FAMILIAR = at least one purchase; UNFAMILIAR = never.
3. **Inventory baseline**: the dealer's own age distribution (median, p25, p75), units per model, and the ages of same-model units.

## Dealer Fit (0–100)

| Part | Points | What earns them |
|---|---|---|
| Seller fit | 30 | Depth of the relationship (up to 20), recency (up to 4), same model bought from the same seller before (up to 6) |
| Model fit | 30 | Repeat purchases of the model across several dates. Capped: a model bought once can't push Fit above 60, twice above 75 |
| Year fit | 15 | How close the car's year is to the years the dealer buys for that model |
| Mileage fit | 15 | How close the mileage is to what the dealer buys for that model |
| Recency | 10 | How recently the dealer last bought the model |

## Inventory Pressure and the aging warning

- **Pressure**: LOW / MODERATE / HIGH from how many comparable units are in stock and how old they are.
- **Aging warning**: 2+ comparable units whose *median* age is more than 1.5× the dealer's median age, or a single comparable unit older than the dealer's p75.

## Priority

| Tier | Rule |
|---|---|
| A | Fit ≥ 75, the model bought 3+ times on 3+ dates, PREFERRED seller (or FAMILIAR with the same model before), LOW pressure |
| B | Fit ≥ 62 |
| C | Fit ≥ 45 |
| D | everything else |

A and B also need year and mileage fit of at least 6 of 15 each, so the car itself resembles what the dealer buys.
Then: an aging warning drops two tiers (one tier for a deep-history model from a PREFERRED seller, v2.4); HIGH pressure
drops one tier; a condition flag in the notes (low grade, condition review, mileage anomaly) drops one tier.

**Run sheet** for auction day = all A and B cars, the strongest C cars, and every car the buyers saved on the auction
site, sorted by lane and lot.

**Buyer Fit** (which of the dealer's buyers usually buys this kind of car, from stock-number prefixes) is shown as a
tie-breaker only. It predicted the right buyer for only 6 of 14 linked purchases in the first test.

## How the method changed (every change came from a graded week and a human approval)

| Version | Change | Evidence that triggered it |
|---|---|---|
| v1 | Ranked by model history, year and mileage | First run |
| v2 | Seller relationship becomes 30 of 100 points; PREFERRED / FAMILIAR / UNFAMILIAR | v1's top picks came from sellers the dealer had never used and none were bought; all 12 real purchases that week came from known sellers |
| v2.1 | Duplicate/internal stock numbers excluded; buyer profiles added | Duplicate records inflated inventory by 20+ cars |
| v2.2 | A third duplicate prefix excluded | New duplicate records appeared in the inventory export |
| v2.3 | Aging warning uses the median age of comparables, not any single old unit; every Saved car goes on the run sheet | One stale unit was burying models the dealer kept buying; Saved cars were bought at about 18% vs about 0.3% for unsaved |
| v2.4 | Aging warning drops one tier instead of two for deep-history models from PREFERRED sellers | Aging-warned cars kept being bought (2 of 10 in two straight weeks) |

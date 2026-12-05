# Evaluation

## Question

Does the scout's list contain the cars the dealership actually goes on to buy, while flagging only a small share of
the run list?

## Ground truth

After each sale the auction issues the dealer a purchase file (every car they bought, with lane/lot and VIN). We
matched those VINs to the scored run list we had produced *before* the sale. Nothing is self-reported: a pick counts
only if the auction's own record shows the car was bought.

## Data used (real, confidential, not in this repo)

- 5 weekly Southern Auto Auction sales, October–November 2026
- 10,371 run-list cars scored
- 52 cars actually bought by the dealership (44 of them were in the run-list files we received)
- Purchase history of about 240 past buys and a fresh inventory snapshot each week

Only aggregate counts and rates are reported here. Seller names, VINs, stock numbers and dollar amounts stay private.

## Results

### Forward test: Nov 25 (the cleanest week, list sent before the sale)

| Measure | Result |
|---|---|
| Run list size | 1,886 cars |
| Auction-day run sheet | 96 cars (about 5% of the list) |
| Dealer's actual buys | 10 |
| Buys that were on the run sheet | **7 of 10** |
| Expected by picking 5% of the list at random | about 0.5 of a car |
| Buys inside the A–C set | 9 of 10 |
| Buys from sellers already in the dealer's history | 9 of 10 |

Buy rate by priority that week:

| Priority | Listed | Bought | Rate |
|---|---|---|---|
| A | 4 | 0 | 0% |
| B | 39 | 2 | 5.1% |
| C | 214 | 7 | 3.3% |
| D | 1,629 | 1 | 0.06% |

### Replay: today's method (v2.4) on all 5 weeks, using only data available before each sale

| Measure | As delivered at the time | v2.4 replayed |
|---|---|---|
| Run sheet (about 4% of each list) holds | 12 of 44 on-list buys | **24 of 44** |
| A–C set (about 1 car in 10) holds | — | **31 of 44**, bought at about **21×** the rate of the rest of the list |
| Top 10% by Dealer Fit holds | — | 20 of 44 |

### Seller relationships

49 of 52 purchases (94%) came from sellers already in the dealer's purchase history. The owner's own estimate was
80–85%. This is why seller fit is 30 of the 100 Dealer Fit points.

### Saved cars

Cars the buyers had saved on the auction website were bought at about 18%, against about 0.3% for unsaved cars, so
every saved car now goes on the run sheet.

## What did not work

- **Nov 18**: 8 of the dealer's 10 buys were not in the run list we received, because the list was saved after the
  sale had started and was cut off. That week could not be graded fairly. Fix: the list is now saved before the sale.
- **B is not reliably beating C yet.** It did on Nov 25 (5.1% vs 3.3%), but not across all weeks. The split that
  works consistently is A–C against D.
- **No A car has been bought yet** (0 of 4 on Nov 25).
- **Buyer Fit** named the right buyer for only 6 of 14 linked purchases, so it stays a tie-breaker.

## Limits

- 52 purchases is a small sample.
- The replay is generous: some v2.3/v2.4 rules were designed after seeing those weeks. Only forward tests (lists sent
  before the sale) are clean, and so far there is one fully clean forward week.
- There is no sold-vehicle data, so the scout does not and cannot claim anything about profit or days to sell.

## How the software itself was verified

- **Engine parity**: the browser engine reproduced the Python engine's Dealer Fit and Priority for all 8,485 cars of
  the first four real auctions (private test). The public `app/test/parity.mjs` repeats the check on the synthetic
  sample: 540 of 540 cars match.
- **End-to-end test**: `app/test/sample_flow.mjs` onboards the synthetic dealer, scores a week and grades it.
- **Count checks**: each weekly report asserted its row counts, duplicate exclusions and tier totals against the
  source files before it was delivered, and the dealership's buyer reviewed the lists.

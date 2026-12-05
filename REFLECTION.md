# Reflection

<!-- DRAFT: written as a starting point. Edit it into your own words before submitting. -->

## What worked

**Building around a real business and real ground truth.** Working with a dealership that buys at the same auction
almost every week gave us something most class projects don't have: an answer key. After every sale the auction's
purchase file told us exactly which cars were bought, so we could grade our list honestly instead of asking people
whether they liked it. On the cleanest week, 7 of the dealer's 10 buys were on a run sheet of 96 cars out of 1,886.

**Letting the data overrule our assumptions.** Our first version ranked cars by model history, and its top picks came
from sellers the dealer had never used. None were bought, and all 12 real purchases that week came from known sellers.
Making the seller relationship 30 of the 100 points was the biggest single improvement. Over five weeks, 49 of 52 buys
came from sellers already in the history, more than the owner's own 80–85% estimate.

**Keeping a human in the loop on purpose.** The scout proposes rule changes with evidence, and a person approves them.
That made every change explainable ("this rule changed because of that graded week") and made the owner more willing
to trust the list. The best signal turned out to be human anyway: cars the buyers had saved on the auction website
were bought at about 18%, against about 0.3% for everything else.

**Using AI to move fast, and code to stay honest.** Claude did the heavy lifting: cleaning files, writing the scoring
scripts, the reports, the web app and the tests. But the scores themselves are plain code, so the same rules run the
same way every week, and a parity test proves the web app and the Python engine agree car for car.

## What didn't work

**Data problems cost us more than scoring problems.** Duplicate internal stock numbers inflated inventory by more than
20 cars before we caught them. One week the run list was saved after the sale started and was cut off, so 8 of the 10
buys weren't even in our file and the week couldn't be graded. We also missed three auctions entirely, which left gaps
in the history.

**Some rules looked right and weren't.** The first aging warning fired whenever a single old car sat on the lot, so it
kept burying models the dealer kept buying. We fixed it twice. Even now, aging-warned cars still get bought sometimes.

**The tiers don't fully separate yet.** A–C against D works clearly (about 21× the buy rate), but B is not reliably
beating C, and no A car has been bought yet. Buyer Fit (guessing which of the three buyers wants a car) was right only
6 of 14 times, so it stays a tie-breaker.

**Keeping private data private took real effort.** The dealership's files hold seller relationships, VINs and prices,
and early outputs mixed them into everything. We ended up building a masked presentation mode, a separate synthetic
sample and leak checks, which is also why this repository runs on made-up data.

## What we would do differently

- **Fix the data pipeline first.** Get the run list saved before every sale and the purchase file sent after every
  sale from week one, before tuning any scores.
- **Run more forward tests, fewer replays.** Replays flatter rules that were designed after seeing the data. We only
  have one fully clean forward week; ten would tell us far more.
- **Add sold-vehicle data early.** Without it we can't say whether the cars the scout likes actually make money or
  sell quickly, which is what the dealer ultimately cares about.
- **Automate the tuning loop.** Test each proposed rule tweak against all past weeks automatically and surface the
  winners for approval, instead of finding them by hand.
- **Design for multiple auctions and dealers from the start.** Many dealers buy at more than one auction, so a
  sellable version needs a parser per auction and seller fit scored per auction.

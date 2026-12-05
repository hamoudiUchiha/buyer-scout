# Buyer Scout

**Auction intelligence for independent used-car dealers.** Every week a wholesale auction publishes a run list of
roughly 2,000 cars. Buyer Scout ranks the few dozen that fit how one dealership actually buys (its models, its trusted
sellers, and what is already sitting on its lot) and hands the buyers a short, lane-by-lane run sheet for auction day.
After the sale it grades itself against what was really bought.

**The scout recommends. People buy.** It never bids, and it cannot change its own rules without a person approving them.

| | |
|---|---|
| 🎬 **Final presentation video** | [Watch on Google Drive](https://drive.google.com/file/d/1iUXW0uPyj2SIxVX5wqj4syH23kGA5gAP/view) (about 9.5 min) |
| 📣 **60-second promo** (vertical, for a non-technical audience) | [Watch on Google Drive](https://drive.google.com/file/d/1Xf4vsmu360IKBsBpTucyxe1-B4oorF8X/view) |
| 🧪 **Try it** | `cd app && npm install && npm run build`, then serve `app/dist/` ([details](#how-to-run-it)) |
| 📝 **Reflection** | [REFLECTION.md](REFLECTION.md) |

![Overview page on the synthetic demo dealership](docs/screenshots/overview.png)

> All data shown in this repository and its screenshots is **synthetic** (a made-up dealership). The real partner
> dealership's data is confidential and is not included. See [Data](#data).

---

## The problem

Independent used-car dealers restock at weekly wholesale auctions. Our partner, a family-owned dealership, buys most
weeks at Southern Auto Auction, where a single sale lists around 2,000 cars across many lanes. Before the sale, three
buyers have to decide which handful are worth researching (history report, condition, value, maximum bid).

Today that filtering happens from memory and by scrolling, and three things make it hard:

- **Volume.** Thousands of rows a week, and research time per car is expensive.
- **Relationships matter more than the car.** The owner estimated that 80–85% of what they buy comes from sellers
  they buy from again and again. Nobody can hold every seller's history in their head.
- **Inventory exposure.** Buying another unit of a model that is already aging on the lot ties up cash. Each of the
  three buyers sees only part of what is in stock.

The cost is missed good cars, research time spent on cars that never fit, and duplicate buys that sit.

## The solution

Buyer Scout is a weekly loop with a human in it:

1. **Before the sale**: upload the run list and today's inventory report. The scout builds three profiles from the
   dealer's own files (what they buy, who they buy from, what is in stock) and scores every car:
   - **Dealer Fit** 0–100 (seller 30, model 30, year 15, mileage 15, recency 10)
   - **Inventory Pressure** and an **aging warning** when comparable units are already sitting
   - **Priority** A–D, and an auction-day **run sheet** sorted by lane and lot (about 5% of the list)
2. **Auction day**: the buyers work from the run sheet. The scout never bids.
3. **After the sale**: upload the auction's purchase file. The scout grades its own list against the real buys and
   adds them to the history, so next week starts from more data.
4. **Method changes**: when a graded week shows a pattern, the scout proposes a rule change with the evidence. A
   person approves or declines it. Every version and its trigger is recorded ([docs/METHOD.md](docs/METHOD.md)).

It started as an AI workflow in a Claude project (plain-English instructions, Python scripts that Claude wrote and
re-ran each week, a 12-section report and a 10-sheet Excel workbook) and grew into a web app that any dealer could
onboard onto with their own files. An "Ask the scout" chat, built on Claude, answers questions from the account's own
data ("why is this car a B?", "which sellers are trending?") using the same read-only tools the pages use.

![Auction week page: ranked targets with the reasons](docs/screenshots/auction-week.png)

## How to run it

**Requirements:** Node.js 18+ and Python 3.10+.

### Web app (synthetic demo)

```bash
cd app
npm install
npm run build                     # builds the demo dealership from the synthetic sample, then dist/index.html
python3 -m http.server -d dist 8000
# open http://localhost:8000
```

The app opens on **Riverside Auto Group**, a made-up dealership with one graded auction week. To run a week yourself:
account menu → **Add a dealership** → **Use a sample dealership**, then drop
`sample/sample-run-list-2026-11-25.csv` on the Auction week page, and after "the sale" drop
`sample/sample-purchases-2026-11-25.csv`. The AI chat only works when the page is published as a Claude Artifact (it
uses the viewer's own claude.ai account and stores no API key); everything else runs in any browser.
More in [app/README.md](app/README.md).

### Python scoring engine

```bash
pip install -r scoring/requirements.txt
python3 scoring/run_sample.py     # scores the synthetic week, prints the top picks, writes scoring/output/sample_scored.csv
```

### Tests

```bash
cd app
node test/sample_flow.mjs         # end to end: onboard -> score a week -> grade it
node test/parity.mjs              # web engine vs Python engine: identical Fit and Priority for all 540 sample cars
```

## Repository layout

```
README.md            this file
REFLECTION.md        what worked, what didn't, what we'd do differently
docs/
  METHOD.md          the scoring rules and how they changed, version by version
  EVALUATION.md      full evaluation: forward test, replay, limits
  screenshots/       app screenshots (synthetic data)
app/                 React web app (the product)
  src/               UI, engine.js (scoring), store.js (weekly cycle), chat.jsx (Ask the scout)
  sample/            SYNTHETIC input files in the real export formats
  pipeline/          make_sample.py, the generator for the synthetic sample
  scripts/           make_demo.mjs, builds the demo account from the sample
  test/              end-to-end and parity tests
scoring/             Python reference engine used for the weekly reports
```

## Data

| Data | Source | In this repo? |
|---|---|---|
| Auction run lists (every car for sale: VIN, year, model, miles, seller, lane/lot, condition grade) | Exported weekly from Southern Auto Auction's dealer website | **No** (real files), synthetic sample instead |
| Purchase history (the dealer's past buys: seller, date, car, VIN, price paid) | The auction's purchase records for the dealer | **No**, synthetic sample instead |
| Inventory report (stock #, days in stock, cost, asking price) | The dealership's inventory management system | **No**, synthetic sample instead |

The real files contain seller relationships, VINs, stock numbers and prices, so they are confidential.
**[`app/sample/`](app/sample/) is SYNTHETIC**: generated by
[`app/pipeline/make_sample.py`](app/pipeline/make_sample.py) with invented dealers, sellers, VINs, stock numbers and
prices, in the same column layout as the real exports, so the code runs on it unchanged. Its numbers (for example the
demo's capture rates) are not real results.

## Evaluation results

Tested against what the dealership actually bought, using the auction's own purchase files as ground truth: **5 real
auctions, 10,371 cars scored, 52 actual buys** (October–November 2026). Aggregate results only; full write-up in
[docs/EVALUATION.md](docs/EVALUATION.md).

| Result | Value |
|---|---|
| Forward test (Nov 25): buys on the 96-car run sheet (about 5% of a 1,886-car list) | **7 of 10** (random would catch about 0.5) |
| Forward test buy rate by priority | B 2/39 (5.1%) · C 7/214 (3.3%) · D 1/1,629 (0.06%) |
| Replay of the current method over all 5 weeks: run sheet capture | **24 of 44** on-list buys (12 of 44 with the lists as originally delivered) |
| Replay: A–C set (about 1 car in 10) | 31 of 44 buys, bought at about **21×** the rate of the rest |
| Buys from sellers already in the dealer's history | **49 of 52 (94%)**, vs the owner's 80–85% estimate |
| Saved-on-website cars bought | about 18% vs about 0.3% for unsaved cars |
| Web engine vs Python engine | identical scores on all 8,485 cars of 4 real auctions (private) and 540 of 540 synthetic |

**Limits we are upfront about:** 52 purchases is a small sample; the replay is generous because some rules were
designed after seeing those weeks; one week (Nov 18) could not be graded because the run list we received was cut off;
no A-priority car has been bought yet, and B is not yet reliably beating C. There is no sold-vehicle data, so the
scout makes no claims about profit or days to sell. The real proof is the next ten clean weeks.

![Evaluation page on the synthetic demo](docs/screenshots/evaluation.png)

## AI tools used, and for what

| Tool | Used for | How we checked it |
|---|---|---|
| **Claude** (Anthropic), in a Claude Project | The weekly analysis workflow: reading and cleaning the input files, writing the Python scoring scripts, producing the weekly report and Excel workbook, backtesting each week against the actual purchases, proposing method changes | Every report asserted its counts against the source files; each week was graded against the auction's purchase file; the dealership's buyer reviewed the lists; rule changes needed a human approval |
| **Claude Code** | Writing the web app (React), porting the Python engine to JavaScript, the synthetic data generator, the tests, this repository | Parity test (identical scores between the two engines), end-to-end test, manual use of the app |
| **Claude** (inside the app) | The "Ask the scout" chat, which answers from the account's data through read-only tools | It can only read; answers cite the account's own numbers; the UI tells users to check important answers against the auction listing |
| **Higgsfield** (Kling models) | AI presenter and b-roll clips for the presentation videos | Reviewed by the team; no dealership data was given to it |
| **ElevenLabs** | Narration voices for the videos | Script written and checked by the team |

Every number in the README, the docs and the videos comes from the scripts' outputs, not from an AI model's memory.
Motion graphics were rendered from code with Playwright, the videos were assembled with FFmpeg, and the background
music was synthesized in Python.

## Citations

**Data**
- Southern Auto Auction run lists and purchase records, accessed through the dealer's account (not public, not included). About the auction: https://www.autoremarketing.com/wholesale/southern-aa-celebrates-65-years-spring-promotions
- The partner dealership's inventory reports (private, not included).

**AI tools**
- Claude, Anthropic: https://www.anthropic.com/claude
- Claude Code, Anthropic: https://www.anthropic.com/claude-code
- Higgsfield: https://higgsfield.ai
- Kling AI (Kuaishou), used through Higgsfield: https://klingai.com
- ElevenLabs: https://elevenlabs.io

**Software libraries**
- React: https://react.dev
- Apache ECharts: https://echarts.apache.org
- Papa Parse: https://www.papaparse.com
- SheetJS: https://sheetjs.com
- esbuild: https://esbuild.github.io
- pandas: https://pandas.pydata.org · NumPy: https://numpy.org · openpyxl: https://openpyxl.readthedocs.io
- Playwright: https://playwright.dev · FFmpeg: https://ffmpeg.org
- Fonts: Inter, Space Grotesk and IBM Plex Mono from Google Fonts: https://fonts.google.com

## Team

Kaan Ates Boyaci · Mohamad Ali Hamadi · Nehal Jaiswal · Fall 2026

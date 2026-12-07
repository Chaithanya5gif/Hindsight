# Hindsight

**Your backtest made +34% a year. Find out what it really made.**

Hindsight is a lie detector for trading backtests. It re-runs a strategy the way you could actually have traded it, then shows exactly where the promised return went:

- **The ghost curve.** The equity curve your backtester showed you, drawn over the curve that was achievable. The gap between them is hindsight.
- **Where the return went.** A waterfall that removes one impossible advantage at a time: filling at a price you couldn't trade, ignoring costs, and cherry-picking the best settings after seeing all the data.
- **The best setting keeps moving.** Every parameter combination on a heatmap, with the path walk-forward testing takes through it. If the "best" setting wanders, there is no stable edge.
- **Could luck do this?** The deflated Sharpe ratio, probability of backtest overfitting (12,870 cross-validation splits), and a race against 1,000 random traders with the same time in the market.
- **The Vault.** The most recent 20% of data is sealed before the audit starts. At the end, your backtester's promise and Hindsight's forecast are compared with what really happened.
- **A grade out of 100,** a downloadable report card and a one-click post.

Everything runs in the browser, in a Web Worker. A full audit (up to 550 backtests, 12,870 CSCV splits, 1,000 random traders) takes under a second. Your data never leaves your machine.

## Does it work?

A lie detector is only useful if it can also say "this one is true". `npm run calibrate` tests it on markets where the truth is known, and on real markets with a sealed future:

| Test | Ordinary backtester | Hindsight |
|---|---|---|
| Pure random walk, 50 audits (no edge can exist) | "Finds" strategies with Sharpe 0.61 | Fails 86% (average score 31/100) |
| Planted trend, trend-following strategies | Sharpe 1.80 | 100% pass, all grade A (average 92) |
| Planted mean reversion, dip-buying strategies | Sharpe 1.35 | 85% pass (average 61) |
| 60 real backtests (12 markets × 5 strategies), sealed last 20% | Overstated future Sharpe by **+0.48** | Forecast overstated it by **+0.15**, 3.3× less biased |

## What testing changed

1. **Noise was passing.** The first scoring graded 39–50% of random-walk strategies C or better: rising markets pay anyone who is invested part of the time. The deflated Sharpe ratio now tests against random timing with the same exposure, not against zero. False passes fell to about 14%.
2. **Two tests gave free points.** Parameter stability and PBO scored noise nearly as well as real edges, so the score was reweighted toward the tests that separate them.
3. **The look-ahead model was too blunt.** Modelling the unshifted pandas bug made dip-buying strategies look *worse* and selected settings that never traded. The default now models the common close-fill shortcut; the pandas bug is an option.
4. **No peeking, verified.** 13 automated tests rewrite the future of a price series and check that no indicator, strategy or fill model changes its past.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # engine tests
npm run calibrate  # re-runs the proof (about 1 minute)
npm run build      # static site in dist/
```

Refresh the bundled prices with `python3 scripts/fetch_data.py public/data`. Pushing to `main` deploys to GitHub Pages through `.github/workflows/deploy.yml` (enable Pages → "GitHub Actions" in the repo settings). The site is static, so Vercel or Netlify work too.

## How it's built

- `src/engine/` is a dependency-free TypeScript audit engine: indicators, 5 strategy families (moving-average crossover, Donchian breakout, time-series momentum, RSI dip buying, Bollinger reversion), three fill models, walk-forward analysis, deflated Sharpe ratio, CSCV/PBO, the monkey test and the vault.
- `src/charts/` holds hand-built SVG charts (d3-scale and d3-shape for maths only).
- `scripts/calibrate.ts` produces `public/data/calibration.json`, which feeds the Proof page.

## Credits

- Bailey & López de Prado, *The Deflated Sharpe Ratio* (2014). Bailey, Borwein, López de Prado & Zhu, *The Probability of Backtest Overfitting* (2015). Pardo, walk-forward analysis.
- Price data: Yahoo Finance (split and dividend adjusted), bundled as static JSON.
- Libraries: React, Vite, d3-scale, d3-shape, Vitest. Fonts: Bricolage Grotesque and IBM Plex Sans (Google Fonts).
- Built with help from Claude Code.

Hindsight is an educational research tool, not investment advice.

# Devpost submission: Hindsight

Copy each section into the matching Devpost field. Replace `[LIVE LINK]` and `[VIDEO LINK]` before submitting.

## Tagline

A lie detector for trading backtests: it removes the hindsight and shows where the returns went.

## The problem

Every trader who has written a backtest has seen a beautiful equity curve that fell apart with real money. Backtests cheat in quiet ways. They fill orders at prices you could not have traded. They ignore costs. Worst of all, you try dozens of settings and keep the best one, which is choosing with knowledge of the future.

Existing backtesters report the best number they can find. None of them tells you how much of that number is real.

## What it does

Pick a market (12 real ones from SPY to Bitcoin to the Nifty 50, or upload your own CSV) and a strategy. Hindsight runs every setting of it, up to 275, and then takes the hindsight away, one piece at a time:

1. **Ghost curve.** The curve your backtester shows, drawn as a ghost over the curve you could actually have achieved. On every audit the real curve visibly drains down from the ghost.
2. **Where the return went.** A waterfall: look-ahead fills, then trading costs, then cherry-picked settings. Each one is measured in return per year.
3. **The best setting keeps moving.** A heatmap of every setting, with the path walk-forward testing takes when it can only use the past. If that path wanders, there is no stable best setting.
4. **Could luck do this?** Three statistical tests, each made readable: the deflated Sharpe ratio, the probability of backtest overfitting across 12,870 train/test splits, and a race against 1,000 random traders who hold for exactly as long as you do.
5. **The Vault.** The latest 20% of history is sealed before anything runs. At the end you open it and see whether your backtester's promise or Hindsight's forecast was right.
6. **Grade and report card.** A score out of 100 and a shareable image.

It all runs in the browser in under a second. Nothing is uploaded.

## How we know it works

A lie detector must also be able to say "this one is true". We tested Hindsight where the truth is known:

- **Pure random walks (no edge can exist):** ordinary backtests still "found" strategies with a Sharpe ratio of 0.61. Hindsight failed 86% of them.
- **Markets with a planted trend:** trend strategies passed 100% of the time, all with an A.
- **Markets with planted mean reversion:** dip-buying strategies passed 85% of the time.
- **60 real backtests with a sealed future:** backtesters overstated future Sharpe by +0.48 on average. Hindsight's forecast overstated it by +0.15, so it was 3.3× less biased.

## How testing shaped the build

- **Version 1 passed too much noise.** 39–50% of random-walk strategies got a C or better. Rising markets reward anyone who is invested part of the time, so we changed the deflated Sharpe test to compare against random timing with the same exposure instead of zero. False passes dropped to about 14%.
- **Two tests gave free points.** Parameter stability and overfitting probability scored noise almost as well as real edges. We reweighted the score toward the tests that actually separate them.
- **The first look-ahead model backfired.** Modelling the classic pandas "forgot to shift" bug made dip-buying strategies look worse, and picked settings that never traded. The default now models the common close-fill shortcut, and the pandas bug is a checkbox.
- **The demo seed fooled us.** Our default random-walk demo happened to be one of the ~14% that pass. Swapping in a nicer seed would have been cherry-picking, the very thing Hindsight catches. So we added a "Try another random market" button and an on-screen false-pass warning instead.
- **No peeking, verified.** 13 automated tests rewrite the future of a price series and check that no indicator, strategy or fill model changes its past.

## How we built it

- TypeScript audit engine with no dependencies: indicators, 5 strategy families, 3 fill models, walk-forward analysis, deflated Sharpe ratio (Bailey and López de Prado), CSCV/PBO (Bailey, Borwein, López de Prado and Zhu), monkey test, vault.
- Prefix sums give O(1) Sharpe on any window, so walk-forward and 12,870 CSCV splits run in milliseconds. The audit runs in a Web Worker.
- React and Vite front end with hand-drawn SVG charts (d3-scale and d3-shape for the maths only).
- A calibration script re-runs every number on the Proof page.

## Challenges

Making statistics land for non-quants. "PBO = 0.48" means nothing to most traders, but "the setting that won on half the history landed in the bottom half on the other half 48% of the time" does. Every test is phrased as a question with a plain answer.

## What's next

- Audit any strategy: paste a TradingView strategy report or a CSV of your own trades.
- Long/short strategies, position sizing and more strategy families.
- Live paper-trading follow-up: keep auditing a strategy after the vault, on new data.

## Built with

typescript, react, vite, d3, web-workers, vitest, python, yahoo-finance

## Team

[Your name]: idea, product direction, testing and demo. (Add each team member and what they contributed. Mention that you built it with Claude Code if you used it.)

## Links

- Live app: [LIVE LINK]
- Code: https://github.com/Chaithanya5gif/hindsight
- Demo video: [VIDEO LINK]

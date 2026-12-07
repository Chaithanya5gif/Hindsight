# Five days of building in public

**One ship a day, at the same time: 10:30 PM IST** (12:00 noon New York, 9:00 AM San Francisco).

Every evening at 10:30 PM IST, that day's work is merged to `main` and the live site redeploys. The day's tweet goes out right after. Each tweet follows one pattern: *I learned something → so I built this.* People share lessons; they scroll past feature lists.

Work in progress is pushed to the `dev` branch during the day, so nothing is lost. Only the 10:30 PM ship touches `main`.

| Day | Date | Ships at | What ships | The lesson behind it |
|---|---|---|---|---|
| 1 | Mon 7 Dec | 10:30 PM IST | Hindsight v1: the audit engine, ghost curve, gap waterfall, luck tests, the Vault, the Proof page | Random noise still produces Sharpe-0.6 "strategies" |
| 2 | Tue 8 Dec | 10:30 PM IST | **Audit your own backtest:** upload a TradingView trade list or a CSV of returns, say how many versions you tried, get a grade | Overfitting can be measured from returns alone |
| 3 | Wed 9 Dec | 10:30 PM IST | **Time machine:** drag a slider to any date and see only what was knowable then; the future is blurred | The "best" setting keeps changing |
| 4 | Thu 10 Dec | 10:30 PM IST | **The graveyard:** all 60 audits on one page, ranked by how much the backtest oversold; link-preview image; fixes from people who tried it | Most classic backtests oversell the future |
| 5 | Fri 11 Dec | 10:30 PM IST | **Launch:** final polish, demo video, launch thread | A backtest is the best of everything you tried |

Live site: https://chaithanya5gif.github.io/hindsight/ (after GitHub Pages is switched on).

## The tweets

Put the link in the first reply on days 1–4; X shows posts with links to fewer people. Attach a screenshot or a 10-second screen recording of that day's feature to every tweet: visuals get several times the reach of text.

Numbers in `{braces}` are filled in from the real data on the day they ship. If the real number doesn't support the sentence, the sentence changes, not the number.

### Day 1: Mon 7 Dec, 10:30 PM IST

> Day 1/5, building in public.
>
> I learned that on a market of pure random noise, a normal backtester still "finds" strategies with a Sharpe of 0.6.
>
> So I built Hindsight: it re-runs your backtest with the hindsight removed and shows where the returns went.

Attach: the ghost-curve screenshot for Tesla dip-buying. First reply: the link, plus "Tesla dip-buying backtest: +12.5%/yr. Without hindsight: +3.3%/yr."

### Day 2: Tue 8 Dec, 10:30 PM IST

> Day 2/5.
>
> I learned you can tell if a backtest is overfit without seeing its code. Its returns and the number of versions tried are enough (the deflated Sharpe ratio).
>
> So now Hindsight audits any backtest. Upload a TradingView trade list, get a grade.

Attach: a recording of uploading a trade list and the grade stamping down.

### Day 3: Wed 9 Dec, 10:30 PM IST

> Day 3/5.
>
> I learned the "best" moving-average setting for the S&P 500 changed {N} times in 15 years. Every backtest assumes you knew the final winner on day one.
>
> So I built a time machine: drag to any date and see only what you could have known then.

Attach: a recording of dragging the time-machine slider.

### Day 4: Thu 10 Dec, 10:30 PM IST

> Day 4/5.
>
> I audited 60 classic backtests (12 markets × 5 strategies) with the last 20% of data sealed.
>
> {N} of 60 lost over half their promised return. They oversold the future 3x more than Hindsight's forecast.
>
> So I published the graveyard.

Attach: a screenshot of the graveyard page.

### Day 5: Fri 11 Dec, 10:30 PM IST (launch)

> Day 5/5. Hindsight is live.
>
> This week taught me: a backtest isn't a forecast. It's the best of everything you tried.
>
> Hindsight removes the hindsight: real fills, real costs, settings picked only from the past, and a sealed vault to check.
>
> Try yours: {link}

Attach: the 2-minute demo video (script in `LAUNCH_PLAN.md`). Pin this tweet. Quote-tweet days 1–4 under it as a thread so new visitors see the whole week.

## Every evening

1. Around 10:30 PM IST: today's work lands on `main`, the site redeploys in about two minutes, and Claude sends you the final tweet text with the real numbers filled in.
2. Open the live site on your phone and check today's feature works.
3. Post the tweet with its screenshot or recording, then the link as the first reply.
4. Spend 15 minutes replying to everyone who comments. Early replies matter more than the post itself.

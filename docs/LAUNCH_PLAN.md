# Hindsight: launch plan

Devpost deadline: **Monday 15 December 2026, 11:45 pm EST** (Tuesday 16 December, 10:15 am IST). Submit by the 15th to keep a buffer. Judging runs 16–20 December, and results come out on 21 December.

Eligibility on the event page says **students only**. Confirm you qualify before you invest the week.

## Build schedule

| Day | Goal |
|---|---|
| Sun 7 Dec | Done: engine, tests, calibration, full web app, report card, README, Devpost draft |
| Mon 8 Dec | Push to GitHub, turn on GitHub Pages and check the live link on your phone. Run 5 audits yourself and note anything confusing. |
| Tue 9 Dec | Show it to 3 traders or friends. Watch them use it without helping and write down where they get stuck. That becomes the "what testing changed" story. |
| Wed 10 Dec | Fix what the testers hit. Optional stretch: upload a CSV of your own strategy's daily returns. |
| Thu 11 Dec | Record the demo video and post the launch tweet. |
| 12–14 Dec | Reply to every comment, post a thread, share in communities, collect user quotes. |
| Mon 15 Dec | Final Devpost submission: video, live link, repo, screenshots, user quotes. |

## Demo video (about 2 minutes, for the 11th)

Judges score execution, originality, value to users, and how testing shaped the build. Hit all four.

1. **Hook (0:00–0:15).** Open on the ghost chart for Tesla dip-buying as the real curve drains down. Voice over: "This backtest says it makes 12.5% a year. Without hindsight, it makes 3.3. Here's where the other 9% went."
2. **Problem (0:15–0:30).** "Every backtest cheats: impossible fills, no costs, and you keep the best of hundreds of settings. No backtester tells you how much of the number is real."
3. **Walk through (0:30–1:20).** Waterfall, then the heatmap with the wandering path ("the best setting keeps moving"), then the 1,000 random traders. End with the moment you **open the Vault**: the backtester's pick made 0, Hindsight's pick made a Sharpe of 0.75.
4. **Proof (1:20–1:45).** Switch to the random-walk market and click "Try another random market" 4–5 times. Show the F's pile up. Then show the Proof page: 86% of noise caught, real edges pass, 3.3× less biased.
5. **Testing story (1:45–2:00).** "Version 1 let half the noise through. Here's what we changed." End on the report card and the link.

Record at 1280×720 or larger with the browser zoomed to 110%. Use Chrome's device toolbar for a phone shot.

## Launch tweet (Thursday 11 December)

Post with the video or the report-card image attached (257 characters with the link):

> Your backtest is lying to you.
>
> I built Hindsight: it re-runs a trading strategy with the hindsight removed and shows where the returns went.
>
> Tesla dip-buying backtest: +12.5%/yr
> Without hindsight: +3.3%/yr
>
> Try it on your strategy:
> [LIVE LINK]

Reply to it straight away with a thread:

1. "On pure random noise, a normal backtester still 'finds' strategies with a Sharpe of 0.6. Hindsight fails 86% of them." Attach the Proof page screenshot.
2. "The Vault: the last 20% of data is sealed until the end. Across 60 real backtests, backtesters overstated the future by 3.3× more than Hindsight's forecast." Attach the vault screenshot.
3. "It runs entirely in your browser. Nothing is uploaded. Built for the Silicon Valley Buildathon. Feedback welcome." Add the GitHub link.

## Getting real users after the 11th

Target: people who backtest and have been burned by it.

- **Communities.** r/algotrading (strongly about overfitting, so lead with the Proof page, not the hype), r/quant, r/IndianStreetBets and r/IndiaInvestments (use the Nifty 50 momentum audit), QuantConnect and TradingView forums, and Hacker News "Show HN" on a weekday morning US time.
- **Hook to share.** Every audit has "Download report card" and "Post on X". Ask early users to post their grade. "My strategy got a D" spreads better than a feature list.
- **Measure it.** Add free, privacy-friendly analytics (Plausible or Umami) before launch. Count audits run, vaults opened and cards shared.
- **Talk to users.** Put a feedback link in the footer (a Google Form or GitHub Discussions). The first 20 replies tell you what to build next. The most likely request is "audit *my* strategy", so CSV import of your own returns is the next feature.
- **Quotes for judges.** By the 15th, add 2–3 real user quotes and your usage numbers to the Devpost page, under value to users.

export default function HowPage() {
  return (
    <div className="report" style={{ marginTop: 12 }}>
      <section className="intro" style={{ paddingBottom: 0 }}>
        <h1>Why backtests lie, and how Hindsight catches it</h1>
        <p>
          A backtest answers “how would this have done?” with information no trader ever had. Hindsight takes that information away, one piece at a
          time, and measures what is left.
        </p>
      </section>
      <section className="panel">
        <div className="how-steps">
          <div className="how-step">
            <div>
              <h3>Run every setting, the way your backtester does</h3>
              <p>
                Each strategy has two settings, like a fast and a slow moving average. Hindsight runs every combination, 96 to 275 of them, and finds
                the best, filling orders at the same close that produced the signal and charging nothing. This is the number most tools show you.
              </p>
            </div>
          </div>
          <div className="how-step">
            <div>
              <h3>Fill orders when you actually could</h3>
              <p>
                A signal built from today's close only exists after the close. Hindsight fills it at the next open, so overnight gaps hit you the way they
                would in real life.
              </p>
            </div>
          </div>
          <div className="how-step">
            <div>
              <h3>Charge for trading</h3>
              <p>Every entry and exit pays commission, spread and slippage. You set the cost; 10 basis points per side is a fair default for liquid markets.</p>
            </div>
          </div>
          <div className="how-step">
            <div>
              <h3>Take away the future</h3>
              <p>
                The backtester's best setting was chosen after seeing all the data. Walk-forward testing fixes that: at the start of each period, pick
                the setting that worked best up to that day, then trade the next period with it. This is the result you could have had.
              </p>
            </div>
          </div>
          <div className="how-step">
            <div>
              <h3>Ask whether luck explains it</h3>
              <p>
                The deflated Sharpe ratio asks how good the best of N tries would look by chance. Combinatorially symmetric cross-validation splits the
                history 12,870 ways to see if the winner keeps winning. And 1,000 random traders, with the same time in the market and the same number
                of trades, show whether your timing beats a coin.
              </p>
            </div>
          </div>
          <div className="how-step">
            <div>
              <h3>Open the vault</h3>
              <p>
                The most recent 20% of history is sealed before anything starts. At the end, Hindsight's forecast and your backtester's promise are
                compared with what actually happened there.
              </p>
            </div>
          </div>
        </div>
      </section>
      <section className="panel prose">
        <h2>What the score means</h2>
        <p className="panel-sub" style={{ marginTop: 10 }}>
          The score out of 100 combines the luck tests: survives deflation (35), beats random timing (30), not overfit (15), keeps the edge it
          promised (15) and stable settings (5). A is 80 and up, B 65, C 50, D 35, below that F. On pure random-walk markets about 86% of
          strategies score D or F.
        </p>
        <p className="panel-sub" style={{ marginTop: 10 }}>
          Research behind it: Bailey &amp; López de Prado, “The Deflated Sharpe Ratio” (2014); Bailey, Borwein, López de Prado &amp; Zhu, “The
          Probability of Backtest Overfitting” (2015); Pardo, “The Evaluation and Optimization of Trading Strategies” (walk-forward analysis).
        </p>
        <p className="panel-sub" style={{ marginTop: 10 }}>
          Hindsight is an educational research tool, not investment advice. A good grade means the backtest is honest about the past, not that the
          future will repeat it.
        </p>
      </section>
    </div>
  );
}

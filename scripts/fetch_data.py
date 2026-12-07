"""Download daily OHLCV from Yahoo Finance and write compact JSON files for the app.

Usage: python3 scripts/fetch_data.py public/data
Prices are split/dividend adjusted using Yahoo's adjclose ratio.
"""
import json, sys, time, urllib.request, math

ASSETS = [
    ("SPY", "S&P 500 ETF", 252),
    ("QQQ", "Nasdaq 100 ETF", 252),
    ("AAPL", "Apple", 252),
    ("NVDA", "Nvidia", 252),
    ("TSLA", "Tesla", 252),
    ("GLD", "Gold ETF", 252),
    ("TLT", "20Y Treasury ETF", 252),
    ("BTC-USD", "Bitcoin", 365),
    ("ETH-USD", "Ethereum", 365),
    ("^NSEI", "Nifty 50", 252),
    ("RELIANCE.NS", "Reliance Industries", 252),
    ("EURUSD=X", "EUR/USD", 252),
]

def fetch(sym):
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(sym)}?period1=946684800&period2={int(time.time())}&interval=1d&events=div,split"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)["chart"]["result"][0]

def main(out):
    index = []
    for sym, name, ann in ASSETS:
        res = fetch(sym)
        q = res["indicators"]["quote"][0]
        adj = res["indicators"].get("adjclose", [{}])[0].get("adjclose") or q["close"]
        rows = []
        for i, ts in enumerate(res["timestamp"]):
            o, h, l, c, v, a = q["open"][i], q["high"][i], q["low"][i], q["close"][i], q["volume"][i], adj[i]
            if None in (o, h, l, c, a) or c <= 0 or o <= 0:
                continue
            f = a / c
            day = int(ts // 86400)
            if rows and rows[-1][0] == day:
                continue
            rows.append([day, o * f, h * f, l * f, a, v or 0])
        def r(x):
            return float(f"{x:.6g}")
        data = {
            "symbol": sym, "name": name, "periodsPerYear": ann,
            "t": [x[0] for x in rows],
            "o": [r(x[1]) for x in rows], "h": [r(x[2]) for x in rows],
            "l": [r(x[3]) for x in rows], "c": [r(x[4]) for x in rows],
        }
        fname = sym.replace("^", "").replace("=", "").replace(".", "_") + ".json"
        with open(f"{out}/{fname}", "w") as fh:
            json.dump(data, fh, separators=(",", ":"))
        index.append({"symbol": sym, "name": name, "file": fname, "bars": len(rows),
                      "from": rows[0][0], "to": rows[-1][0], "periodsPerYear": ann})
        print(sym, len(rows))
        time.sleep(0.5)
    with open(f"{out}/index.json", "w") as fh:
        json.dump(index, fh, indent=1)

if __name__ == "__main__":
    import urllib.parse
    main(sys.argv[1])

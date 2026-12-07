/** Indicators. Each value at index i uses only data up to and including bar i. NaN during warm-up. */

export function sma(x: Float64Array, n: number): Float64Array {
  const out = new Float64Array(x.length).fill(NaN);
  let s = 0;
  for (let i = 0; i < x.length; i++) {
    s += x[i];
    if (i >= n) s -= x[i - n];
    if (i >= n - 1) out[i] = s / n;
  }
  return out;
}

export function rollingStd(x: Float64Array, n: number): Float64Array {
  const out = new Float64Array(x.length).fill(NaN);
  let s = 0, s2 = 0;
  for (let i = 0; i < x.length; i++) {
    s += x[i];
    s2 += x[i] * x[i];
    if (i >= n) {
      s -= x[i - n];
      s2 -= x[i - n] * x[i - n];
    }
    if (i >= n - 1) {
      const m = s / n;
      out[i] = Math.sqrt(Math.max(0, s2 / n - m * m));
    }
  }
  return out;
}

/** Wilder's RSI. */
export function rsi(c: Float64Array, n: number): Float64Array {
  const out = new Float64Array(c.length).fill(NaN);
  let gain = 0, loss = 0;
  for (let i = 1; i < c.length; i++) {
    const d = c[i] - c[i - 1];
    const g = d > 0 ? d : 0;
    const l = d < 0 ? -d : 0;
    if (i <= n) {
      gain += g / n;
      loss += l / n;
      if (i === n) out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
    } else {
      gain = (gain * (n - 1) + g) / n;
      loss = (loss * (n - 1) + l) / n;
      out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
    }
  }
  return out;
}

/** Highest value of x over the n bars BEFORE i (excludes bar i). Monotonic deque, O(T). */
export function priorMax(x: Float64Array, n: number): Float64Array {
  return priorExtreme(x, n, (a, b) => a >= b);
}

/** Lowest value of x over the n bars BEFORE i (excludes bar i). */
export function priorMin(x: Float64Array, n: number): Float64Array {
  return priorExtreme(x, n, (a, b) => a <= b);
}

function priorExtreme(x: Float64Array, n: number, keep: (a: number, b: number) => boolean): Float64Array {
  const out = new Float64Array(x.length).fill(NaN);
  const dq = new Int32Array(x.length);
  let head = 0, tail = 0;
  for (let i = 0; i < x.length; i++) {
    // window for output i is [i-n, i-1]
    if (i >= n) out[i] = x[dq[head]];
    while (tail > head && !keep(x[dq[tail - 1]], x[i])) tail--;
    dq[tail++] = i;
    while (dq[head] <= i - n) head++;
  }
  return out;
}

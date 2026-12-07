/** One instrument's daily bars. Prices are adjusted. `t` is days since 1970-01-01 (UTC). */
export interface Series {
  symbol: string;
  name: string;
  periodsPerYear: number;
  t: Int32Array;
  o: Float64Array;
  h: Float64Array;
  l: Float64Array;
  c: Float64Array;
  synthetic?: boolean;
}

export interface RawSeries {
  symbol: string;
  name: string;
  periodsPerYear: number;
  t: number[];
  o: number[];
  h: number[];
  l: number[];
  c: number[];
}

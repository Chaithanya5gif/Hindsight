export interface MarketOption {
  id: string;
  label: string;
  group: "Real markets" | "Test markets (truth is known)";
  file?: string;
  preset?: "noise" | "trend" | "revert";
  blurb?: string;
}

export const TEST_MARKETS: MarketOption[] = [
  { id: "noise", label: "Random walk: no edge exists", group: "Test markets (truth is known)", preset: "noise", blurb: "A coin-flip market. Any strategy that looks good here is pure hindsight." },
  { id: "trend", label: "Planted trend edge", group: "Test markets (truth is known)", preset: "trend", blurb: "A market with a real, hidden trend. Trend-following genuinely works here." },
  { id: "revert", label: "Planted mean reversion", group: "Test markets (truth is known)", preset: "revert", blurb: "Each day partly undoes the day before. Dip-buying genuinely works here." },
];

export interface IndexEntry {
  symbol: string;
  name: string;
  file: string;
  bars: number;
  from: number;
  to: number;
  periodsPerYear: number;
}

// Statewide millionaires by wealth range. The town circles can't be split this
// way (the per-person export behind them has no net-worth field), so the key
// gives the statewide picture beside them. Altrata's rows are cumulative
// ($1m+, $20m+, $50m+); these are the exclusive bands, 2024 column of
// "Market sizing wealth data for Hawaiʻi" (Altrata, Nov 9 2025).
export const MILLIONAIRE_TIERS = [
  { range: '$1M–$20M', people: 80569, wealth: 197.1 },
  { range: '$20M–$50M', people: 880, wealth: 26.3 },
  { range: '$50M+', people: 365, wealth: 69.3 },
];

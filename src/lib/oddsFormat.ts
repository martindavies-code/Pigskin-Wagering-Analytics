import { americanToDecimal } from './analytics';

/** How betting prices are shown across the site. American is the site's native format. */
export type OddsFormat = 'american' | 'decimal' | 'fractional';

/** Decimal price (1 + profit per unit) for an American price, already in analytics as americanToDecimal. */
export function decimalToAmerican(decimal: number): number {
  if (decimal >= 2) return Math.round((decimal - 1) * 100);
  if (decimal > 1) return Math.round(-100 / (decimal - 1));
  return 0;
}

export function formatAmerican(american: number): string {
  const a = Math.round(american);
  return a > 0 ? `+${a}` : `${a}`;
}

/** Decimal prices show two places, the usual bookmaker convention (1.91, 2.50, 10.57). */
export function formatDecimal(decimal: number): string {
  return decimal.toFixed(2);
}

/** Best p/q approximation of x with q <= maxDen, by continued fractions. */
function approximateFraction(x: number, maxDen: number): [number, number] {
  let h: [number, number] = [1, 0];
  let k: [number, number] = [0, 1];
  let y = x;
  for (;;) {
    const a = Math.floor(y + 1e-12);
    const hNext = a * h[0] + h[1];
    const kNext = a * k[0] + k[1];
    if (kNext > maxDen) return [h[0], k[0]];
    h = [hNext, h[0]];
    k = [kNext, k[0]];
    const frac = y - a;
    if (frac < 1e-12) return [h[0], k[0]];
    y = 1 / frac;
  }
}

/**
 * The standard bookmaker's odds ladder (profit per unit staked), used to round
 * fractional prices that would otherwise need a big denominator. Values only;
 * duplicates such as 6/4 and 3/2 are listed once.
 */
const ODDS_LADDER: [number, number][] = [
  [1, 100], [1, 66], [1, 50], [1, 40], [1, 33], [1, 25], [1, 20], [1, 16], [1, 12],
  [1, 10], [1, 9], [1, 8], [1, 7], [1, 6], [1, 5], [2, 9], [1, 4], [2, 7], [3, 10],
  [1, 3], [4, 11], [2, 5], [4, 9], [1, 2], [8, 15], [4, 7], [8, 13], [2, 3], [4, 5],
  [5, 6], [10, 11], [20, 21], [1, 1], [11, 10], [6, 5], [5, 4], [11, 8], [7, 5],
  [6, 4], [13, 8], [7, 4], [15, 8], [2, 1], [9, 4], [5, 2], [11, 4], [3, 1],
  [10, 3], [7, 2], [4, 1], [9, 2], [5, 1], [11, 2], [6, 1], [13, 2], [7, 1],
  [15, 2], [8, 1], [9, 1], [10, 1], [11, 1], [12, 1], [14, 1], [16, 1], [18, 1],
  [20, 1], [22, 1], [25, 1], [28, 1], [33, 1], [40, 1], [50, 1], [66, 1], [100, 1],
];

/**
 * Fractional (UK) price for a decimal price.
 * Exact fractions are shown when they reduce to a denominator of 20 or less
 * (so -110 is 10/11, not 91/100). Anything worse rounds to the nearest price on
 * the standard bookmaker's ladder (so +957, exactly 957/100, shows as 10/1).
 * Even money shows as "evens".
 */
export function formatFractional(decimal: number): string {
  if (decimal <= 1) return '0/1';
  const r = decimal - 1;
  let [p, q] = approximateFraction(r, 100);
  if (q > 20) {
    let best: [number, number] = ODDS_LADDER[0];
    let bestDist = Infinity;
    const logR = Math.log(r);
    for (const [lp, lq] of ODDS_LADDER) {
      const dist = Math.abs(Math.log(lp / lq) - logR);
      if (dist < bestDist) {
        bestDist = dist;
        best = [lp, lq];
      }
    }
    [p, q] = best;
  }
  if (p === q) return 'evens';
  return `${p}/${q}`;
}

/** Show an American price in the chosen display format. */
export function formatOdds(american: number, format: OddsFormat): string {
  if (format === 'american') return formatAmerican(american);
  const decimal = americanToDecimal(american);
  return format === 'decimal' ? formatDecimal(decimal) : formatFractional(decimal);
}

/** Show a decimal price (the site's internal pricing unit) in the chosen display format. */
export function formatDecimalOdds(decimal: number, format: OddsFormat): string {
  if (format === 'decimal') return formatDecimal(decimal);
  if (format === 'american') return formatAmerican(decimalToAmerican(decimal));
  return formatFractional(decimal);
}

/** The moneyline price bands used by the moneyline buckets and the essay. */
export type PriceBand = 'heavy-fav' | 'fav' | 'near-even' | 'dog' | 'long-shot';

/** Compact label for a moneyline price band in the chosen format. */
export function priceBandLabel(band: PriceBand, format: OddsFormat): string {
  const F = (a: number) => formatOdds(a, format);
  switch (band) {
    case 'heavy-fav':
      return format === 'american' ? `Heavy fav (${F(-300)}+)` : `Heavy fav (${F(-300)} or shorter)`;
    case 'fav':
      return format === 'american' ? `Fav (${F(-150)} to ${F(-299)})` : `Fav (${F(-299)} to ${F(-150)})`;
    case 'near-even':
      return `Near even (${F(-149)} to ${F(149)})`;
    case 'dog':
      return `Dog (${F(150)} to ${F(299)})`;
    case 'long-shot':
      return format === 'american' ? `Long shot (${F(300)}+)` : `Long shot (${F(300)} or longer)`;
  }
}

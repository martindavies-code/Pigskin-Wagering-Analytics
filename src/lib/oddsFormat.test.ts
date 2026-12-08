import { describe, it, expect } from 'vitest';
import { americanToDecimal } from './analytics';
import {
  decimalToAmerican,
  formatAmerican,
  formatDecimal,
  formatDecimalOdds,
  formatFractional,
  formatOdds,
  priceBandLabel,
} from './oddsFormat';

describe('decimalToAmerican', () => {
  it('round-trips common American prices', () => {
    for (const a of [-1000, -300, -150, -110, -105, 100, 150, 300, 957, 2000]) {
      expect(decimalToAmerican(americanToDecimal(a))).toBe(a);
    }
  });

  it('converts decimal prices both ways', () => {
    expect(decimalToAmerican(2.5)).toBe(150);
    expect(decimalToAmerican(1.5)).toBe(-200);
    expect(decimalToAmerican(1.25)).toBe(-400);
  });
});

describe('formatAmerican', () => {
  it('keeps the sign and rounds to a whole number', () => {
    expect(formatAmerican(-110)).toBe('-110');
    expect(formatAmerican(957)).toBe('+957');
    expect(formatAmerican(-105.4)).toBe('-105');
  });
});

describe('formatDecimal', () => {
  it('shows two places', () => {
    expect(formatDecimal(americanToDecimal(-110))).toBe('1.91');
    expect(formatDecimal(2.5)).toBe('2.50');
    expect(formatDecimal(4)).toBe('4.00');
    expect(formatDecimal(americanToDecimal(957))).toBe('10.57');
  });
});

describe('formatFractional', () => {
  it('shows exact fractions when the denominator is small', () => {
    expect(formatFractional(americanToDecimal(-110))).toBe('10/11');
    expect(formatFractional(americanToDecimal(300))).toBe('3/1');
    expect(formatFractional(americanToDecimal(150))).toBe('3/2');
    expect(formatFractional(americanToDecimal(-300))).toBe('1/3');
    expect(formatFractional(americanToDecimal(-150))).toBe('2/3');
    expect(formatFractional(1.95)).toBe('19/20');
  });

  it('shows even money as "evens"', () => {
    expect(formatFractional(2)).toBe('evens');
    expect(formatFractional(americanToDecimal(100))).toBe('evens');
  });

  it('rounds awkward prices to the standard odds ladder', () => {
    // +957 is exactly 957/100; a bookmaker would write 10/1.
    expect(formatFractional(americanToDecimal(957))).toBe('10/1');
    // -105 is exactly 20/21 (denominator 21), kept from the ladder rather than 100/105.
    expect(formatFractional(americanToDecimal(-105))).toBe('20/21');
    // -115 is exactly 20/23, nearest standard price is 5/6... or 20/23? 20/23 = 0.86957, 5/6 = 0.83333.
    expect(formatFractional(americanToDecimal(-115))).toBe('5/6');
  });

  it('never invents a price for a void bet', () => {
    expect(formatFractional(1)).toBe('0/1');
  });
});

describe('formatOdds / formatDecimalOdds', () => {
  it('renders one price in all three formats', () => {
    expect(formatOdds(-110, 'american')).toBe('-110');
    expect(formatOdds(-110, 'decimal')).toBe('1.91');
    expect(formatOdds(-110, 'fractional')).toBe('10/11');
    expect(formatOdds(957, 'american')).toBe('+957');
    expect(formatOdds(957, 'decimal')).toBe('10.57');
    expect(formatOdds(957, 'fractional')).toBe('10/1');
  });

  it('formats a decimal price without changing its value', () => {
    expect(formatDecimalOdds(1.9091, 'decimal')).toBe('1.91');
    expect(formatDecimalOdds(americanToDecimal(-110), 'american')).toBe('-110');
    expect(formatDecimalOdds(americanToDecimal(-110), 'fractional')).toBe('10/11');
  });
});

describe('priceBandLabel', () => {
  it('keeps the original American labels', () => {
    expect(priceBandLabel('heavy-fav', 'american')).toBe('Heavy fav (-300+)');
    expect(priceBandLabel('fav', 'american')).toBe('Fav (-150 to -299)');
    expect(priceBandLabel('near-even', 'american')).toBe('Near even (-149 to +149)');
    expect(priceBandLabel('dog', 'american')).toBe('Dog (+150 to +299)');
    expect(priceBandLabel('long-shot', 'american')).toBe('Long shot (+300+)');
  });

  it('renders the same bands in decimal and fractional', () => {
    expect(priceBandLabel('heavy-fav', 'decimal')).toBe('Heavy fav (1.33 or shorter)');
    expect(priceBandLabel('long-shot', 'decimal')).toBe('Long shot (4.00 or longer)');
    expect(priceBandLabel('dog', 'decimal')).toBe('Dog (2.50 to 3.99)');
    expect(priceBandLabel('heavy-fav', 'fractional')).toBe('Heavy fav (1/3 or shorter)');
    expect(priceBandLabel('long-shot', 'fractional')).toBe('Long shot (3/1 or longer)');
  });
});

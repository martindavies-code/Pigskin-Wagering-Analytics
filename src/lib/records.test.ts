import { describe, expect, it } from 'vitest';
import gamesJson from '../../public/data/games.json';
import { computeRecordBooks } from './records';
import type { GameRecord } from '../types/nfl';

const games = gamesJson as unknown as GameRecord[];

describe('computeRecordBooks', () => {
  it('finds plausible all-time records in the real dataset', () => {
    const r = computeRecordBooks(games)!;
    expect(r.firstSeason).toBe(1999);
    expect(r.lastSeason).toBe(2026);
    // Biggest spreads in the modern era sit around four touchdowns.
    expect(r.biggestSpread.line).toBeGreaterThanOrEqual(20);
    expect(r.biggestSpread.line).toBeLessThanOrEqual(45);
    expect(r.biggestSpread.favourite).not.toBe(r.biggestSpread.underdog);
    // Biggest ATS margin must be at least the biggest spread (a covered biggest spread beats it).
    expect(r.biggestAtsMargin.atsMargin).toBeGreaterThanOrEqual(40);
    expect(r.biggestAtsMargin.atsMargin).toBeLessThanOrEqual(80);
    // NFL closing totals live in a band of roughly 30 to 70.
    expect(r.highestTotal.line).toBeGreaterThanOrEqual(50);
    expect(r.highestTotal.line).toBeLessThanOrEqual(70);
    expect(r.lowestTotal.line).toBeGreaterThanOrEqual(25);
    expect(r.lowestTotal.line).toBeLessThanOrEqual(40);
    expect(r.lowestTotal.line).toBeLessThan(r.highestTotal.line);
    // The longest-priced winner is a heavy underdog but not infinite.
    expect(r.biggestMoneylineUpset).not.toBeNull();
    expect(r.biggestMoneylineUpset!.moneyline).toBeGreaterThanOrEqual(500);
    expect(r.biggestMoneylineUpset!.moneyline).toBeLessThanOrEqual(2500);
    expect(r.biggestMoneylineUpset!.season).toBeGreaterThanOrEqual(2006);
  });

  it('grades the biggest spread cover from the favourite side', () => {
    const fake: GameRecord[] = [
      {
        game_id: 'x1',
        season: 2020,
        week: 3,
        game_type: 'REG',
        gameday: '2020-09-27',
        away_team: 'NYJ',
        home_team: 'KC',
        away_score: 3,
        home_score: 42,
        location: 'Home',
        result: 39,
        spread_line: 21,
        total_line: 45,
      } as unknown as GameRecord,
    ];
    const r = computeRecordBooks(fake)!;
    expect(r.biggestSpread.favourite).toBe('KC');
    expect(r.biggestSpread.line).toBe(21);
    // Won by 39 laying 21: covered by 18.
    expect(r.biggestSpread.atsMargin).toBe(18);
    expect(r.biggestAtsMargin.team).toBe('KC');
    expect(r.biggestAtsMargin.atsMargin).toBe(18);
    expect(r.highestTotal.outcome).toBe('push');
    expect(r.lowestTotal.outcome).toBe('push');
    expect(r.biggestMoneylineUpset).toBeNull();
  });
});

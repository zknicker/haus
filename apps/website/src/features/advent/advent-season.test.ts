import { expect, test } from 'bun:test';
import {
    adventDoors,
    adventSeason,
    allDoorsOpen,
    doorColor,
    doorState,
    isTodayUnopened,
} from './advent-season.ts';
import { parseDebugToday, readLocalToday } from './local-today.ts';

test('the season runs a door a day through Dec 24, then every door until Jan 6', () => {
    const season = (month: number, day: number, year = 2026) => adventSeason({ day, month, year });

    expect(season(11, 30)).toBeNull();
    expect(season(7, 15)).toBeNull();
    expect(season(12, 1)).toEqual({ today: 1, year: 2026 });
    expect(season(12, 24)).toEqual({ today: 24, year: 2026 });
    expect(season(12, 25)).toEqual({ today: allDoorsOpen, year: 2026 });
    expect(season(12, 31)).toEqual({ today: allDoorsOpen, year: 2026 });
    expect(season(1, 1, 2027)).toEqual({ today: allDoorsOpen, year: 2026 });
    expect(season(1, 6, 2027)).toEqual({ today: allDoorsOpen, year: 2026 });
    expect(season(1, 7, 2027)).toBeNull();
});

test('past doors are open, today waits to be opened, the rest are locked', () => {
    const none: ReadonlySet<number> = new Set();

    expect(doorState(3, 12, none)).toBe('past');
    expect(doorState(12, 12, none)).toBe('today-closed');
    expect(doorState(12, 12, new Set([12]))).toBe('today-open');
    expect(doorState(13, 12, none)).toBe('locked');
    expect(new Set(adventDoors.map((day) => doorState(day, allDoorsOpen, none)))).toEqual(
        new Set(['past'])
    );
    expect(isTodayUnopened({ today: 5, year: 2026 }, none)).toBe(true);
    expect(isTodayUnopened({ today: 5, year: 2026 }, new Set([5]))).toBe(false);
    expect(isTodayUnopened({ today: allDoorsOpen, year: 2026 }, none)).toBe(false);
    expect([1, 2, 3, 4, 24].map(doorColor)).toEqual(['red', 'green', 'gold', 'red', 'gold']);
});

test('today is the local calendar date unless a valid debug date stands in', () => {
    expect(readLocalToday(new Date(2026, 10, 2, 23, 59), null)).toEqual({
        day: 2,
        month: 11,
        year: 2026,
    });
    expect(readLocalToday(new Date(2026, 10, 2), '2026-12-12')).toEqual({
        day: 12,
        month: 12,
        year: 2026,
    });
    expect(
        ['2026-12-32', '2026-02-30', '12/12/2026', 'tomorrow', '', null].map(parseDebugToday)
    ).toEqual([null, null, null, null, null, null]);
});

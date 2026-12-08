import { expect, test } from 'bun:test';
import { openAdventDay, parseOpenedDays } from './use-opened-days.ts';

test('parses only valid door numbers and treats junk as none opened', () => {
    expect([...parseOpenedDays('[1,3,24]')]).toEqual([1, 3, 24]);
    expect([...parseOpenedDays('[0,25,2.5,"4",5]')]).toEqual([5]);
    expect([...parseOpenedDays('{"a":1}')]).toEqual([]);
    expect([...parseOpenedDays('not json')]).toEqual([]);
    expect([...parseOpenedDays(null)]).toEqual([]);
});

test('opening a door persists it once, in door order, for that Server and year only', () => {
    const items = new Map<string, string>();
    const storage = {
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, value: string) => {
            items.set(key, value);
        },
    };
    openAdventDay('srv_open', 2026, 7, storage);
    openAdventDay('srv_open', 2026, 3, storage);
    openAdventDay('srv_open', 2026, 7, storage);

    openAdventDay('srv_other', 2027, 1, storage);

    expect([...items]).toEqual([
        ['haus.advent-opened:srv_open:2026', '[3,7]'],
        ['haus.advent-opened:srv_other:2027', '[1]'],
    ]);
});

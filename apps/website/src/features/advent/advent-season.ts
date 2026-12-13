import { adventDoorCount } from '@haus/api';
import type { LocalDay } from './local-today.ts';

export interface AdventSeason {
    readonly today: number;
    readonly year: number;
}

export const allDoorsOpen = adventDoorCount + 1;

const twelfthNight = 6;

export function adventSeason({ day, month, year }: LocalDay) {
    if (month === 12) {
        return { today: Math.min(day, allDoorsOpen), year } satisfies AdventSeason | null;
    }
    if (month === 1 && day <= twelfthNight) {
        return { today: allDoorsOpen, year: year - 1 } satisfies AdventSeason | null;
    }
    return null;
}

export type DoorState = 'past' | 'today-closed' | 'today-open' | 'locked';

export function doorState(door: number, today: number, opened: ReadonlySet<number>) {
    if (door < today) {
        return 'past' satisfies DoorState;
    }
    if (door === today) {
        return (opened.has(door) ? 'today-open' : 'today-closed') satisfies DoorState;
    }
    return 'locked' satisfies DoorState;
}

export function isTodayUnopened(season: AdventSeason, opened: ReadonlySet<number>) {
    return season.today <= adventDoorCount && !opened.has(season.today);
}

export type DoorColor = 'red' | 'green' | 'gold';

const doorColors: readonly DoorColor[] = ['red', 'green', 'gold'];

export function doorColor(door: number) {
    return doorColors[(door - 1) % doorColors.length] ?? 'red';
}

export const adventDoors: readonly number[] = Array.from(
    { length: adventDoorCount },
    (_, index) => index + 1
);

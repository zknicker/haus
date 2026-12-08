import { adventDoorCount } from '@haus/api';

const earliestZoneLeadMs = 14 * 60 * 60 * 1000;
const decemberMonthIndex = 11;
const allDoors = adventDoorCount + 1;

export class AdventDoorLockedError extends Error {
    constructor(throughDay: number, openThrough: number) {
        super(
            openThrough === 0
                ? 'The advent calendar has not opened yet.'
                : `Door ${throughDay} is still shut; doors are open through ${openThrough}.`
        );
        this.name = 'AdventDoorLockedError';
    }
}

export class AdventTimeZoneError extends Error {
    constructor(timeZone: string) {
        super(`"${timeZone}" is not an IANA time zone.`);
        this.name = 'AdventTimeZoneError';
    }
}

export function latestOpenDay(year: number, now: Date): number {
    const earliest = new Date(now.getTime() + earliestZoneLeadMs);
    const earliestYear = earliest.getUTCFullYear();
    if (earliestYear > year) {
        return allDoors;
    }
    if (earliestYear < year || earliest.getUTCMonth() < decemberMonthIndex) {
        return 0;
    }
    return Math.min(earliest.getUTCDate(), allDoors);
}

export function openDoors(
    input: { throughDay: number; year: number },
    now: Date,
    options: { preview: boolean } = { preview: false }
): number[] {
    const openThrough = latestOpenDay(input.year, now);
    if (!options.preview && input.throughDay > openThrough) {
        throw new AdventDoorLockedError(input.throughDay, openThrough);
    }
    const lastDoor = Math.min(input.throughDay, adventDoorCount);
    return Array.from({ length: lastDoor }, (_, index) => index + 1);
}

export function requireIanaTimeZone(timeZone: string): string {
    if (!ianaZoneName.test(timeZone)) {
        throw new AdventTimeZoneError(timeZone);
    }
    try {
        new Intl.DateTimeFormat('en-US', { timeZone });
    } catch {
        throw new AdventTimeZoneError(timeZone);
    }
    return timeZone;
}

const ianaZoneName = /^(?:UTC|[A-Za-z][A-Za-z_-]*(?:\/[A-Za-z0-9_+-]+)+)$/;

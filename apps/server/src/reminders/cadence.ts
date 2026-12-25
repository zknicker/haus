const weekdays = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

export type ReminderRepeat =
    | { intervalMs: number; kind: 'every'; spec: string }
    | { hour: number; kind: 'daily'; minute: number; spec: string }
    | { days: number[]; hour: number; kind: 'weekly'; minute: number; spec: string };

export function parseReminderRepeat(spec: string) {
    const every = /^every:(\d+)([mhd])$/u.exec(spec);
    if (every?.[1] && every[2]) {
        const amount = Number(every[1]);
        if (!(Number.isSafeInteger(amount) && amount >= 1)) {
            return null;
        }
        const unitMs = every[2] === 'm' ? 60_000 : every[2] === 'h' ? 3_600_000 : 86_400_000;
        const intervalMs = amount * unitMs;
        return (
            Number.isSafeInteger(intervalMs) ? { intervalMs, kind: 'every', spec } : null
        ) satisfies ReminderRepeat | null;
    }

    const daily = /^daily@(\d{2}):(\d{2})$/u.exec(spec);
    if (daily?.[1] && daily[2]) {
        const time = parseTime(daily[1], daily[2]);
        return (time ? { ...time, kind: 'daily', spec } : null) satisfies ReminderRepeat | null;
    }

    const weekly = /^weekly:([a-z,]+)@(\d{2}):(\d{2})$/u.exec(spec);
    if (!(weekly?.[1] && weekly[2] && weekly[3])) {
        return null;
    }
    const time = parseTime(weekly[2], weekly[3]);
    const days = [
        ...new Set(
            weekly[1].split(',').map((day) => weekdays.indexOf(day as (typeof weekdays)[number]))
        ),
    ].sort((left, right) => left - right);
    if (!time || days.length === 0 || days.includes(-1)) {
        return null;
    }
    const daySpec = days.map((day) => weekdays[day]).join(',');
    return {
        days,
        ...time,
        kind: 'weekly',
        spec: `weekly:${daySpec}@${weekly[2]}:${weekly[3]}`,
    } satisfies ReminderRepeat | null;
}

export function parseReminderSnooze(value: string) {
    const match = /^(\d+)([mhd])$/u.exec(value);
    if (!(match?.[1] && match[2])) {
        return null;
    }
    const amount = Number(match[1]);
    if (!(Number.isSafeInteger(amount) && amount >= 1)) {
        return null;
    }
    const unitMs = match[2] === 'm' ? 60_000 : match[2] === 'h' ? 3_600_000 : 86_400_000;
    const intervalMs = amount * unitMs;
    return Number.isSafeInteger(intervalMs) ? intervalMs : null;
}

export function nextReminderFireAt(repeat: ReminderRepeat, afterMs: number, timezone: string) {
    if (repeat.kind === 'every') {
        const candidate = afterMs + repeat.intervalMs;
        if (!Number.isFinite(new Date(candidate).getTime())) {
            throw new Error('Reminder recurrence exceeds the supported date range.');
        }
        return candidate;
    }

    const acceptedDays = repeat.kind === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : repeat.days;
    const local = wallClockParts(new Date(afterMs), timezone);
    for (let offset = 0; offset <= 8; offset++) {
        const date = new Date(Date.UTC(local.year, local.month - 1, local.day + offset));
        if (!acceptedDays.includes(date.getUTCDay())) {
            continue;
        }
        const candidate = epochForWallClock(
            {
                day: date.getUTCDate(),
                hour: repeat.hour,
                minute: repeat.minute,
                month: date.getUTCMonth() + 1,
                year: date.getUTCFullYear(),
            },
            timezone
        );
        if (candidate > afterMs) {
            return candidate;
        }
    }
    throw new Error('A valid reminder cadence must have a future fire time.');
}

export function nextReminderFireAfterFiring(
    repeat: ReminderRepeat,
    fired: { nowMs: number; scheduledForMs: number },
    timezone: string
) {
    const daySlot = pendingSlotOnFiredDay(repeat, fired.scheduledForMs, timezone);
    return nextReminderFireAt(repeat, Math.max(fired.nowMs, daySlot ?? fired.nowMs), timezone);
}

function pendingSlotOnFiredDay(repeat: ReminderRepeat, scheduledForMs: number, timezone: string) {
    if (
        repeat.kind === 'every' ||
        nextReminderFireAt(repeat, scheduledForMs - 1, timezone) === scheduledForMs
    ) {
        return null;
    }
    const slot = nextReminderFireAt(repeat, scheduledForMs, timezone);
    const slotDay = wallClockParts(new Date(slot), timezone);
    const firedDay = wallClockParts(new Date(scheduledForMs), timezone);
    const sameDay =
        slotDay.year === firedDay.year &&
        slotDay.month === firedDay.month &&
        slotDay.day === firedDay.day;
    return sameDay ? slot : null;
}

export function isValidReminderTimezone(timezone: string) {
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format();
        return true;
    } catch {
        return false;
    }
}

function parseTime(hourText: string, minuteText: string) {
    const hour = Number(hourText);
    const minute = Number(minuteText);
    return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59 ? { hour, minute } : null;
}

function wallClockParts(date: Date, timezone: string) {
    const formatter = new Intl.DateTimeFormat('en-US', {
        day: '2-digit',
        hour: '2-digit',
        hour12: false,
        minute: '2-digit',
        month: '2-digit',
        timeZone: timezone,
        year: 'numeric',
    });
    const parts = new Map(formatter.formatToParts(date).map((part) => [part.type, part.value]));
    return {
        day: Number(parts.get('day')),
        hour: Number(parts.get('hour')),
        minute: Number(parts.get('minute')),
        month: Number(parts.get('month')),
        year: Number(parts.get('year')),
    };
}

function epochForWallClock(
    target: { day: number; hour: number; minute: number; month: number; year: number },
    timezone: string
) {
    const targetValue = wallClockValue(target);
    let guess = Date.UTC(target.year, target.month - 1, target.day, target.hour, target.minute);
    for (let pass = 0; pass < 2; pass++) {
        const seen = wallClockParts(new Date(guess), timezone);
        const difference = targetValue - wallClockValue(seen);
        if (difference === 0) {
            return guess;
        }
        guess += difference;
    }
    const seenValue = wallClockValue(wallClockParts(new Date(guess), timezone));
    return seenValue < targetValue ? guess + (targetValue - seenValue) : guess;
}

function wallClockValue(parts: {
    day: number;
    hour: number;
    minute: number;
    month: number;
    year: number;
}) {
    return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
}

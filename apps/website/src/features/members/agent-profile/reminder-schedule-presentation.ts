import type { Reminder } from '@haus/api';
import { dayKey, daysBetween, formatViewerCadence, isKnownTimeZone } from './reminder-cadence.ts';

export type ReminderKind = 'once' | 'recurring';

type ScheduleFields = Pick<Reminder, 'fireAt' | 'repeat' | 'timezone'>;

export interface ScheduleContext {
    locale?: string;
    now?: number;
    viewerZone: string;
}

export function reminderKind(reminder: Pick<Reminder, 'repeat'>) {
    return (reminder.repeat ? 'recurring' : 'once') satisfies ReminderKind;
}

export function reminderKindLabel(kind: ReminderKind) {
    return kind === 'once' ? 'One-time reminder' : 'Recurring reminder';
}

export function formatReminderRowSummary(reminder: ScheduleFields, context: ScheduleContext) {
    const { locale, now, viewerZone } = resolveContext(context);
    const fire = new Date(reminder.fireAt);
    const time = formatClock(fire, viewerZone, locale);
    if (!reminder.repeat) {
        return `Once · ${capitalize(dayPhrase(fire, now, viewerZone, locale))} at ${time}`;
    }
    const cadence = formatViewerCadence(reminder.repeat, reminder, viewerZone, locale);
    const day = dayPhrase(fire, now, viewerZone, locale);
    const next = cadence.endsWith(` at ${time}`) ? day : `${day} at ${time}`;
    return `${cadence} · Next run ${next}`;
}

export interface ReminderScheduleDetail {
    nextRun: string;
    repeats: string;
    timezone: string;
}

export function formatReminderScheduleDetail(reminder: ScheduleFields, context: ScheduleContext) {
    const { locale, now, viewerZone } = resolveContext(context);
    const fire = new Date(reminder.fireAt);
    return {
        nextRun: `${capitalize(dayPhrase(fire, now, viewerZone, locale, true))} at ${formatClock(fire, viewerZone, locale)}`,
        repeats: reminder.repeat
            ? formatViewerCadence(reminder.repeat, reminder, viewerZone, locale)
            : "Doesn't repeat",
        timezone: timezoneLine(fire, reminder.timezone, viewerZone, locale),
    } satisfies ReminderScheduleDetail;
}

function resolveContext(context: ScheduleContext) {
    return {
        locale: context.locale,
        now: context.now ?? Date.now(),
        viewerZone: context.viewerZone,
    };
}

function timezoneLine(fire: Date, zone: string, viewerZone: string, locale?: string) {
    if (!isKnownTimeZone(zone)) {
        return `${zone} · Unrecognized timezone`;
    }
    const label = zoneLabel(zone);
    if (offsetName(fire, zone) === offsetName(fire, viewerZone)) {
        return `${label} · Same as yours`;
    }
    const sameDay = dayKey(fire, zone) === dayKey(fire, viewerZone);
    const there = new Intl.DateTimeFormat(locale, {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: zone,
        ...(sameDay ? {} : { weekday: 'short' }),
    }).format(fire);
    return `${label} · ${there} there`;
}

function dayPhrase(
    fire: Date,
    now: number,
    viewerZone: string,
    locale: string | undefined,
    fullDate = false
) {
    const fireDay = dayKey(fire, viewerZone);
    const today = dayKey(new Date(now), viewerZone);
    const offset = daysBetween(today, fireDay);
    if (!fullDate && Math.abs(offset) <= 1) {
        return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(offset, 'day');
    }
    return new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
        timeZone: viewerZone,
        weekday: 'short',
        ...(fullDate || fireDay.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}),
    }).format(fire);
}

function formatClock(date: Date, timeZone: string, locale?: string) {
    return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone }).format(
        date
    );
}

function offsetName(date: Date, timeZone: string) {
    return new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
        .formatToParts(date)
        .find((part) => part.type === 'timeZoneName')?.value;
}

function zoneLabel(zone: string) {
    if (
        /^(Africa|America|Antarctica|Arctic|Asia|Atlantic|Australia|Europe|Indian|Pacific)\//u.test(
            zone
        )
    ) {
        return `${zone.split('/').at(-1)?.replaceAll('_', ' ')} time`;
    }
    return zone;
}

function capitalize(value: string) {
    return value.charAt(0).toLocaleUpperCase() + value.slice(1);
}

import type { AdventEntry } from '@haus/api';
import { useReducedMotion } from 'motion/react';
import * as React from 'react';
import { flushSync } from 'react-dom';
import {
    type AdventCalendarRead,
    useAdventCalendar,
} from '../../hooks/advent/use-advent-calendar.ts';
import { AdventDayCard, type AdventDayText } from './advent-day-card.tsx';
import { AdventDoor } from './advent-door.tsx';
import { type AdventSeason, adventDoors, doorState } from './advent-season.ts';
import { openAdventDay, useOpenedDays } from './use-opened-days.ts';
import './advent-calendar.css';

const revealCardDelayMs = 950;

type View =
    | { readonly kind: 'doors' }
    | { readonly day: number; readonly kind: 'revealing' }
    | { readonly day: number; readonly kind: 'card' };

export function AdventCalendar({ season, serverId }: { season: AdventSeason; serverId: string }) {
    const read = useAdventCalendar(serverId, season.year, season.today);
    const opened = useOpenedDays(serverId, season.year);
    const reducedMotion = useReducedMotion() === true;
    const [view, setView] = React.useState<View>({ kind: 'doors' });
    const [revealedDay, setRevealedDay] = React.useState<number | null>(null);
    const doorsRef = React.useRef<HTMLOListElement>(null);
    const revealTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

    React.useEffect(
        () => () => {
            if (revealTimer.current !== null) {
                clearTimeout(revealTimer.current);
            }
        },
        []
    );

    const openDoor = (day: number) => {
        const state = doorState(day, season.today, opened);
        if (state === 'locked' || view.kind !== 'doors') {
            return;
        }
        if (state === 'today-closed') {
            setRevealedDay(day);
            openAdventDay(serverId, season.year, day);
            if (!reducedMotion) {
                setView({ day, kind: 'revealing' });
                revealTimer.current = setTimeout(() => {
                    revealTimer.current = null;
                    setView({ day, kind: 'card' });
                }, revealCardDelayMs);
                return;
            }
        }
        setView({ day, kind: 'card' });
    };

    const showDoors = (day: number) => {
        flushSync(() => setView({ kind: 'doors' }));
        doorsRef.current?.querySelector<HTMLElement>(`[data-door="${day}"]`)?.focus();
    };

    return (
        <>
            <ol
                aria-label="Advent doors"
                className="grid grid-cols-6 gap-2"
                hidden={view.kind === 'card'}
                inert={view.kind === 'revealing'}
                ref={doorsRef}
            >
                {adventDoors.map((day) => (
                    <li key={day}>
                        <AdventDoor
                            day={day}
                            entry={entryFor(read, day)}
                            onOpen={openDoor}
                            revealing={day === revealedDay}
                            state={doorState(day, season.today, opened)}
                        />
                    </li>
                ))}
            </ol>
            {view.kind === 'card' ? (
                <AdventDayCard
                    day={view.day}
                    key={view.day}
                    onBack={() => showDoors(view.day)}
                    text={dayText(read, view.day)}
                />
            ) : null}
        </>
    );
}

function entryFor(read: AdventCalendarRead, day: number) {
    return (
        read.status === 'success' ? (read.entries.find((entry) => entry.day === day) ?? null) : null
    ) satisfies AdventEntry | null;
}

function dayText(read: AdventCalendarRead, day: number) {
    if (read.status === 'pending') {
        return { kind: 'pending' } satisfies AdventDayText;
    }
    const entry = entryFor(read, day);
    return (entry ? { entry, kind: 'entry' } : { kind: 'failed' }) satisfies AdventDayText;
}

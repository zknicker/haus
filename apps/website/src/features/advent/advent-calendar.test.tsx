import { describe, expect, test } from 'bun:test';
import type { AdventEntry } from '@haus/api';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createTRPCQueryUtils } from '@trpc/react-query';
import { observable } from '@trpc/server/observable';
import { renderToStaticMarkup } from 'react-dom/server';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { AdventCalendar } from './advent-calendar.tsx';
import { AdventDayCard } from './advent-day-card.tsx';
import type { AdventSeason } from './advent-season.ts';
import { openAdventDay } from './use-opened-days.ts';

const entries: readonly AdventEntry[] = [
    {
        day: 1,
        fact: 'messages-sent',
        kind: 'fact',
        line: [
            { strong: false, text: 'You sent ' },
            { strong: true, text: '4,812 messages' },
            { strong: false, text: ' this year.' },
        ],
        title: 'Messages sent',
    },
];

describe('the calendar', () => {
    test('renders 24 doors at once: past open, today glowing shut, the rest locked', () => {
        const markup = renderCalendar({ today: 3, year: 2026 }, 'srv_render_a', entries);
        const states = doorStates(markup);

        expect(states).toHaveLength(24);
        expect(states.slice(0, 4)).toEqual([
            [1, 'past'],
            [2, 'past'],
            [3, 'today-closed'],
            [4, 'locked'],
        ]);
        expect(states.slice(3).every(([, state]) => state === 'locked')).toBe(true);
        expect(markup).toContain('aria-label="December 1, Messages sent"');
        expect(markup).toContain('aria-label="December 3, today’s door"');
        expect(markup).not.toContain('See all days');
    });

    test("today's door stays open once opened here", () => {
        openAdventDay('srv_render_b', 2026, 3, null);
        const markup = renderCalendar({ today: 3, year: 2026 }, 'srv_render_b', entries);

        expect(doorStates(markup)[2]).toEqual([3, 'today-open']);
    });

    test('doors render while the read is pending, with no words yet', () => {
        const markup = renderCalendar({ today: 25, year: 2026 }, 'srv_render_c', null);

        expect(doorStates(markup).every(([, state]) => state === 'past')).toBe(true);
        expect(markup).toContain('aria-label="December 1"');
        expect(markup).not.toContain('Messages sent');
    });
});

describe('the day card', () => {
    test("shows the day, the title and the innkeeper's line with its numbers bold", () => {
        const markup = renderToStaticMarkup(
            <AdventDayCard
                day={1}
                onBack={() => undefined}
                text={{ entry: entries[0] as AdventEntry, kind: 'entry' }}
            />
        );

        expect(markup).toContain('Day 1 · December 1');
        expect(markup).toContain('Messages sent');
        expect(markup).toMatch(/<strong[^>]*>4,812 messages<\/strong>/);
        expect(markup.indexOf('this year.')).toBeLessThan(markup.indexOf('See all days'));
    });

    test('stays blank while pending and falls back to an in-voice line when the read fails', () => {
        const fallback = 'The ledger&#x27;s stuck in the snow. Try again in a bit.';
        const pending = renderToStaticMarkup(
            <AdventDayCard day={4} onBack={() => undefined} text={{ kind: 'pending' }} />
        );
        const failed = renderToStaticMarkup(
            <AdventDayCard day={4} onBack={() => undefined} text={{ kind: 'failed' }} />
        );

        expect(pending).not.toContain('<h3');
        expect(pending).not.toContain(fallback);
        expect(failed).toContain(fallback);
        expect(failed).not.toContain('<h3');
    });

    test('Dec 24 opens the recap: the stats and the closing line', () => {
        const markup = renderToStaticMarkup(
            <AdventDayCard
                day={24}
                onBack={() => undefined}
                text={{
                    entry: {
                        closing: [
                            { strong: false, text: 'Same chair next year, ' },
                            { strong: true, text: 'Zach' },
                        ],
                        day: 24,
                        fact: 'recap',
                        kind: 'recap',
                        stats: [
                            { label: 'messages', value: '4,812' },
                            { label: 'agents', value: '7' },
                        ],
                        title: 'Your year in Haus',
                    },
                    kind: 'entry',
                }}
            />
        );

        expect(markup).toContain('Day 24 · Christmas Eve');
        expect(markup).toMatch(/<dt[^>]*>messages<\/dt><dd[^>]*>4,812<\/dd>/);
        expect(markup).toMatch(/<strong[^>]*>Zach<\/strong>/);
        expect(markup.indexOf('Zach')).toBeLessThan(markup.indexOf('See all days'));
    });
});

function renderCalendar(
    season: AdventSeason,
    serverId: string,
    calendar: readonly AdventEntry[] | null
) {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
    });
    const client = hausTrpc.createClient({
        links: [() => () => observable(() => () => undefined)],
    });
    if (calendar) {
        createTRPCQueryUtils({ client, queryClient }).advent.calendar.setData(
            {
                serverId,
                throughDay: season.today,
                timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
                year: season.year,
            },
            { entries: calendar } as never
        );
    }
    return renderToStaticMarkup(
        <QueryClientProvider client={queryClient}>
            <hausTrpc.Provider client={client} queryClient={queryClient}>
                <AdventCalendar season={season} serverId={serverId} />
            </hausTrpc.Provider>
        </QueryClientProvider>
    );
}

function doorStates(markup: string) {
    return [...markup.matchAll(/<button[^>]*data-door="[^>]*>/g)].map(([tag]) => [
        Number(/data-door="(\d+)"/.exec(tag)?.[1]),
        /data-state="([a-z-]+)"/.exec(tag)?.[1],
    ]);
}

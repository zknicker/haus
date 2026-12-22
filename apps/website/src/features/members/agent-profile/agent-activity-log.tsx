import * as React from 'react';
import { useReadsLanded } from '../../../lib/use-reads-landed.ts';
import { cn } from '../../../lib/utils.ts';
import { TraceLayoutProvider } from '../../turn-trace/turn-trace-grid.tsx';
import {
    type ActivityLogAgent,
    type ActivityLogDay,
    type ActivityLogEntry,
    type ActivityLogFilter,
    readLogDays,
    readOpenOnArrival,
    readPinnedDay,
    useLogEntries,
} from './agent-activity-log-entries.ts';
import { useArrivalJournal } from './agent-activity-log-journal.ts';
import { ActivityLogOverview } from './agent-activity-log-overview.tsx';
import {
    type ActivityLogStores,
    ActivityLogStoresContext,
    JournalQueue,
    LinkedHoverStore,
    StepMarksStore,
} from './agent-activity-log-stores.ts';
import { ActivityLogTurn } from './agent-activity-log-turn.tsx';
import type { TurnDetailAccess } from './agent-activity-model.ts';
import type { AgentActivityTurn } from './agent-activity-turns.ts';

export function AgentActivityLog({
    agent,
    serverId,
    turns,
    ...log
}: Omit<ActivityLogProps, 'entries' | 'filter'> & {
    agent: ActivityLogAgent;
    turns: readonly AgentActivityTurn[];
}) {
    const entries = useLogEntries(serverId, [{ agent, turns }]);
    return (
        <ActivityLog
            {...log}
            entries={entries}
            filter={{ agentIds: [agent.id] }}
            serverId={serverId}
        />
    );
}

interface ActivityLogProps {
    access: TurnDetailAccess;
    dayBarAction?: React.ReactNode;
    entries: readonly ActivityLogEntry[];
    filter: ActivityLogFilter;
    footer?: React.ReactNode;
    serverId: string;
    serverSlug: string;
}

export function ActivityLog({
    access,
    dayBarAction,
    entries,
    filter,
    footer,
    serverId,
    serverSlug,
}: ActivityLogProps) {
    const isRunning = entries.some((entry) => entry.row.latest.kind === 'active');
    const now = useLogNow(isRunning);
    const days = readLogDays(entries, filter, now);
    const landed = useReadsLanded(useArrivalJournal({ access, days, serverId }));
    const showAgent = filter.agentIds.length > 1;
    const [toggled, setToggled] = React.useState<ReadonlyMap<string, boolean>>(new Map());
    const openByDefault = readOpenOnArrival(days);
    const isOpen = (runId: string) => toggled.get(runId) ?? openByDefault.has(runId);
    const setOpen = React.useCallback((runId: string, open: boolean) => {
        setToggled((current) => new Map(current).set(runId, open));
    }, []);
    const [stores] = React.useState<ActivityLogStores>(() => ({
        hover: new LinkedHoverStore(),
        marks: new StepMarksStore(),
        queue: new JournalQueue(),
        reveal: (runId) => {
            setOpen(runId, true);
            requestAnimationFrame(() =>
                scrollToLogTarget(`[data-log-turn="${CSS.escape(runId)}"]`)
            );
        },
    }));
    const root = React.useRef<HTMLDivElement>(null);
    const [viewedKey, setViewedKey] = useViewedDay(root);
    const { day, newer, older } = readPinnedDay(days, viewedKey);
    const showDay = (next: ActivityLogDay) => {
        setViewedKey(next.key, true);
        scrollToLogTarget(`[data-log-day="${CSS.escape(next.key)}"]`);
    };

    if (!landed) {
        return <div aria-busy="true" className="min-h-0 flex-1" />;
    }
    return (
        <ActivityLogStoresContext value={stores}>
            <TraceLayoutProvider layout="log">
                <div className="@container/activity-log min-w-0 cursor-default" ref={root}>
                    <div
                        className={cn(
                            'grid min-w-0 text-sm [--trace-ground:var(--background)]',
                            '[--trace-pad:calc(var(--spacing)*3)]',
                            '[--trace-lead:calc(4.5rem+var(--spacing)*2)]',
                            showAgent
                                ? '[--log-title-inset:calc(var(--spacing)*32)]'
                                : '[--log-title-inset:calc(var(--spacing)*6)]',
                            '@max-2xl/activity-log:[--trace-lead:calc(3.75rem+var(--spacing)*2)]'
                        )}
                        data-activity-log
                        data-turn-trace
                    >
                        {day ? (
                            <ActivityLogOverview
                                access={access}
                                action={dayBarAction}
                                day={day}
                                newer={newer}
                                now={now}
                                older={older}
                                onDayChange={showDay}
                                serverId={serverId}
                                showAgent={showAgent}
                            />
                        ) : null}
                        {days.map((logDay, dayIndex) =>
                            logDay.entries.length === 0 ? (
                                <QuietStretch day={logDay} key={logDay.key} />
                            ) : (
                                <section
                                    aria-label={logDay.label}
                                    className={cn(
                                        'grid min-w-0 scroll-mt-28 content-start',
                                        dayIndex === days.length - 1 && 'min-h-[calc(100dvh-14rem)]'
                                    )}
                                    data-log-day={logDay.key}
                                    key={logDay.key}
                                >
                                    <h3
                                        className={cn(
                                            'activity-log__day',
                                            dayIndex === 0 && 'sr-only'
                                        )}
                                    >
                                        {logDay.label}
                                        <span className="activity-log__day-count">
                                            {logDay.entries.length}
                                        </span>
                                    </h3>
                                    <div className="divide-separator grid min-w-0 divide-y">
                                        {logDay.entries.map((entry) => (
                                            <ActivityLogTurn
                                                access={access}
                                                entry={entry}
                                                isOpen={isOpen(entry.row.latest.runId)}
                                                key={entry.row.latest.runId}
                                                onOpenChange={(open) =>
                                                    setOpen(entry.row.latest.runId, open)
                                                }
                                                serverId={serverId}
                                                serverSlug={serverSlug}
                                                showAgent={showAgent}
                                            />
                                        ))}
                                    </div>
                                </section>
                            )
                        )}
                        {footer}
                    </div>
                </div>
            </TraceLayoutProvider>
        </ActivityLogStoresContext>
    );
}

function QuietStretch({ day }: { day: ActivityLogDay }) {
    return (
        <section aria-label={`${day.label}, no activity`} className="grid min-w-0" data-log-quiet>
            <p className="text-muted px-(--trace-pad) py-3 text-sm">{`No activity · ${day.label}`}</p>
        </section>
    );
}

function useViewedDay(root: React.RefObject<HTMLDivElement | null>) {
    const [key, setKey] = React.useState<string | null>(null);
    const lockedUntil = React.useRef(0);
    React.useEffect(() => {
        let frame = 0;
        const read = () => {
            frame = 0;
            const node = root.current;
            if (!node || performance.now() < lockedUntil.current) {
                return;
            }
            const strip = node.querySelector('[data-log-overview]')?.getBoundingClientRect();
            const edge = (strip?.bottom ?? 0) + 8;
            let current: string | null = null;
            for (const section of node.querySelectorAll<HTMLElement>('[data-log-day]')) {
                if (section.getBoundingClientRect().top <= edge) {
                    current = section.dataset.logDay ?? null;
                }
            }
            setKey(current);
        };
        const onScroll = () => {
            frame ||= requestAnimationFrame(read);
        };
        document.addEventListener('scroll', onScroll, { capture: true, passive: true });
        return () => {
            document.removeEventListener('scroll', onScroll, { capture: true });
            cancelAnimationFrame(frame);
        };
    }, [root]);
    const choose = React.useCallback((next: string, fromSwitcher = false) => {
        if (fromSwitcher) {
            lockedUntil.current = performance.now() + 900;
        }
        setKey(next);
    }, []);
    return [key, choose] satisfies [string | null, (key: string, fromSwitcher?: boolean) => void];
}

function useLogNow(isRunning: boolean) {
    const [now, setNow] = React.useState(() => Date.now());
    React.useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), isRunning ? 1000 : 30_000);
        return () => window.clearInterval(timer);
    }, [isRunning]);
    return now;
}

function scrollToLogTarget(selector: string) {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document
        .querySelector(selector)
        ?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}

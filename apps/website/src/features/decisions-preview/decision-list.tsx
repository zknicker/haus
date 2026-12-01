import { Segment } from '@heroui-pro/react';
import * as React from 'react';
import { DecisionFilterMenu, matchesFilter } from './decision-filters.tsx';
import { DecisionRows } from './decision-rows.tsx';
import { openDecisions, useDecisions } from './decisions-store.ts';
import type { Decision, DecisionStatus } from './decisions.fixture.ts';

export function DecisionListPane({
    filter,
    hideCounts,
    onFilterChange,
    onSelect,
    onTabChange,
    selectedId,
    shown,
    tab,
}: {
    filter: string;
    hideCounts: boolean;
    onFilterChange: (filter: string) => void;
    onSelect: (id: string) => void;
    onTabChange: (tab: DecisionStatus) => void;
    selectedId: string | null;
    shown: readonly Decision[];
    tab: DecisionStatus;
}) {
    const all = useDecisions();
    const counts = {
        closed: all.filter((decision) => decision.status === 'closed').length,
        open: openDecisions(all).length,
        progress: all.filter((decision) => decision.status === 'progress').length,
    };
    return (
        <aside
            aria-label="Decision list"
            className="border-separator flex w-[320px] shrink-0 flex-col border-e"
        >
            <div className="flex items-center gap-1 px-3 pt-2 pb-1">
                <Segment
                    aria-label="Decisions"
                    className="min-w-0 flex-1"
                    onSelectionChange={(key) => onTabChange(String(key) as DecisionStatus)}
                    selectedKey={tab}
                    size="sm"
                >
                    {tabs.map((entry) => (
                        <Segment.Item id={entry.id} key={entry.id}>
                            {entry.label}
                            {entry.id === 'closed' || hideCounts ? null : (
                                <span className="text-muted tabular-nums">{counts[entry.id]}</span>
                            )}
                        </Segment.Item>
                    ))}
                </Segment>
                <DecisionFilterMenu
                    decisions={decisionsInTab(all, tab)}
                    onChange={onFilterChange}
                    value={filter}
                />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-2 pt-1.5 pb-4">
                {shown.length > 0 ? (
                    <DecisionRows
                        decisions={shown}
                        label={tabs.find((entry) => entry.id === tab)?.label ?? 'Decisions'}
                        onSelect={onSelect}
                        selectedId={selectedId}
                    />
                ) : null}
            </div>
        </aside>
    );
}

export function decisionsInTab(all: readonly Decision[], tab: DecisionStatus) {
    return tab === 'open' ? openDecisions(all) : all.filter((decision) => decision.status === tab);
}

export function useShownDecisions(tab: DecisionStatus, filter: string) {
    const all = useDecisions();
    return React.useMemo(
        () => decisionsInTab(all, tab).filter((decision) => matchesFilter(decision, filter)),
        [all, filter, tab]
    );
}

const tabs = [
    { id: 'open', label: 'Needs you' },
    { id: 'progress', label: 'In progress' },
    { id: 'closed', label: 'Closed' },
] as const satisfies readonly { id: DecisionStatus; label: string }[];

import type { Agent } from '@haus/api';
import * as React from 'react';
import { type ActiveAgent, busiestWeek, weekShare } from './active-agents.ts';
import { CaptainActivityRow } from './captain-activity-row.tsx';
import { StripRowList } from './strip-section-rows.tsx';

export function CaptainActivityList({
    entries,
    listId,
    onOpenAgent,
}: {
    entries: readonly ActiveAgent[];
    listId: string;
    onOpenAgent: (agent: Agent) => void;
}) {
    const rows = React.useMemo(
        () => entries.map((entry) => ({ entry, id: entry.agent.id })),
        [entries]
    );
    const busiest = busiestWeek(entries);

    return (
        <StripRowList
            emptyLabel="No activity this week."
            listId={listId}
            renderRow={({ entry }) => (
                <CaptainActivityRow
                    activity={entry}
                    onOpen={() => onOpenAgent(entry.agent)}
                    share={weekShare(entry, busiest)}
                />
            )}
            rows={rows}
        />
    );
}

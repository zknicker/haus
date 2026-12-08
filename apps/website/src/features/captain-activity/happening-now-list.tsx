import { ItemCard } from '@heroui-pro/react';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { AgentAvatar } from '../members/agent-avatar.tsx';
import type { HappeningNowRow } from './happening-now-rows.ts';
import { StripListMark, StripListRow, stripMarkSize } from './strip-list-row.tsx';
import { StripRowList } from './strip-section-rows.tsx';

export function HappeningNowList({
    listId,
    onOpenRow,
    rows,
}: {
    listId: string;
    onOpenRow: (row: HappeningNowRow) => void;
    rows: readonly HappeningNowRow[];
}) {
    return (
        <StripRowList
            emptyLabel="Nothing running."
            listId={listId}
            renderRow={(row) => (
                <StripListRow
                    label={`${row.agent.name}: ${row.agent.step}`}
                    onOpen={() => onOpenRow(row)}
                >
                    <StripListMark>
                        {row.agent.agent ? (
                            <AgentAvatar agent={row.agent.agent} size={stripMarkSize} />
                        ) : (
                            <EntityAvatar name={row.agent.name} size={stripMarkSize} />
                        )}
                    </StripListMark>
                    <ItemCard.Content>
                        <ItemCard.Title>{row.agent.name}</ItemCard.Title>
                        <ItemCard.Description>{row.agent.label}</ItemCard.Description>
                    </ItemCard.Content>
                </StripListRow>
            )}
            rows={rows}
        />
    );
}

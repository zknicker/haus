import { Sidebar } from '@heroui-pro/react';
import { UnreadDot } from '../../components/chats/unread-dot.tsx';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { cn } from '../../lib/utils.ts';
import type { Decision } from './decisions.fixture.ts';
import { useDecisionCaptain } from './use-decision-captain.ts';

export function DecisionRows({
    decisions,
    label,
    onSelect,
    selectedId,
}: {
    decisions: readonly Decision[];
    label: string;
    onSelect: (id: string) => void;
    selectedId: string | null;
}) {
    return (
        <Sidebar.Menu aria-label={label} className="decision-rows">
            {decisions.map((decision) => (
                <DecisionRow
                    decision={decision}
                    isCurrent={decision.id === selectedId}
                    key={decision.id}
                    onSelect={() => onSelect(decision.id)}
                />
            ))}
        </Sidebar.Menu>
    );
}

function DecisionRow({
    decision,
    isCurrent,
    onSelect,
}: {
    decision: Decision;
    isCurrent: boolean;
    onSelect: () => void;
}) {
    const captain = useDecisionCaptain(decision.captain);
    const source = decision.crewTask
        ? `${captain.name}'s crew · ${decision.crewTask}`
        : captain.name;
    return (
        <Sidebar.MenuItem
            className="h-auto py-1.5"
            data-decision-row={decision.id}
            id={decision.id}
            isCurrent={isCurrent}
            onAction={onSelect}
            textValue={decision.question}
        >
            <Sidebar.MenuIcon className="self-start pt-0.5">
                <EntityAvatar name={captain.name} size={18} src={captain.avatarUrl} />
            </Sidebar.MenuIcon>
            <Sidebar.MenuItemContent className="items-start">
                <span className="flex min-w-0 flex-1 flex-col">
                    <Sidebar.MenuLabel
                        className={cn(decision.unread && 'text-foreground font-medium')}
                    >
                        {decision.question}
                    </Sidebar.MenuLabel>
                    <span className="text-muted flex min-w-0 items-center gap-1.5 text-xs">
                        {decision.priority === 4 && decision.status === 'open' ? (
                            <span className="text-accent shrink-0 font-medium">Due tonight</span>
                        ) : null}
                        <span className="truncate">{source}</span>
                        <span className="ms-auto shrink-0 tabular-nums">{decision.age}</span>
                    </span>
                </span>
                <UnreadDot count={decision.unread ? 1 : 0} />
            </Sidebar.MenuItemContent>
        </Sidebar.MenuItem>
    );
}

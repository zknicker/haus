import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { cn } from '../../lib/utils.ts';
import type { Decision } from './decisions.fixture.ts';
import { useDecisionCaptain } from './use-decision-captain.ts';

export function DecisionByline({
    className,
    decision,
}: {
    className?: string;
    decision: Decision;
}) {
    const captain = useDecisionCaptain(decision.captain);
    return (
        <span className={cn('flex min-w-0 items-center gap-2', className)}>
            <EntityAvatar name={captain.name} size={20} src={captain.avatarUrl} />
            <span className="truncate">
                {decision.crewTask ? `${captain.name}'s crew · ${decision.crewTask}` : captain.name}
            </span>
        </span>
    );
}

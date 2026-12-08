import {
    Cancel01Icon,
    CheckmarkCircle02Icon,
    Undo02Icon,
} from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import type { ClosedDecision } from './decision-copy.ts';

export interface ResolvedDecisionProps {
    answer: string | null;
    byline: string;
    decision: ClosedDecision;
    label: string;
}

export function ResolvedDecision({ answer, byline, decision, label }: ResolvedDecisionProps) {
    return (
        <div aria-label={label} className="flex min-w-0 flex-col gap-0.5" role="group">
            <p className="font-medium" data-selectable-text="">
                {decision.question}
            </p>
            <p className="text-muted flex min-w-0 items-center gap-1.5 text-sm">
                <Icon
                    aria-hidden="true"
                    className={
                        decision.status === 'answered' ? 'text-success shrink-0' : 'shrink-0'
                    }
                    icon={statusIcons[decision.status]}
                    size={14}
                />
                <span className="truncate">{answer ? `${answer} · ${byline}` : byline}</span>
            </p>
        </div>
    );
}

const statusIcons = {
    answered: CheckmarkCircle02Icon,
    closed: Cancel01Icon,
    withdrawn: Undo02Icon,
} as const;

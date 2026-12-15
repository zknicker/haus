import { Cancel01Icon, Undo02Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { type ClosedDecision, closedDecisionText } from './decision-copy.ts';

export function ResolvedDecision({
    addressee,
    asker,
    decision,
}: {
    addressee: string;
    asker: string;
    decision: ClosedDecision;
}) {
    const status = closedDecisionText(decision, { addressee, asker });
    return (
        <div className="flex min-w-0 flex-col gap-0.5">
            <p className="font-medium" data-selectable-text="">
                {decision.question}
            </p>
            <p className="decision-outcome text-muted items-center gap-1.5 text-sm">
                {decision.status === 'answered' ? null : (
                    <Icon
                        aria-hidden="true"
                        icon={decision.status === 'closed' ? Cancel01Icon : Undo02Icon}
                        size={14}
                    />
                )}
                {status}
            </p>
        </div>
    );
}

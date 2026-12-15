import type { Decision } from '@haus/api';
import type { ReactNode } from 'react';
import { decisionDueText } from './decision-copy.ts';

export function OpenDecisionChatCard({
    addressee,
    children,
    decision,
    media,
}: {
    addressee: string;
    children: ReactNode;
    decision: Extract<Decision, { status: 'open' }>;
    media: ReactNode;
}) {
    const due = decisionDueText(decision.dueAt);
    return (
        <div
            aria-label={`Decision for ${addressee}`}
            className="flex min-w-0 flex-col gap-2"
            role="group"
        >
            <div className="flex flex-col gap-1">
                <p className="font-medium" data-selectable-text="">
                    {decision.question}
                </p>
                {decision.evidence ? (
                    <p className="text-muted text-sm whitespace-pre-wrap" data-selectable-text="">
                        {decision.evidence}
                    </p>
                ) : null}
                {due ? (
                    <p className={due.past ? 'text-danger text-xs' : 'text-muted text-xs'}>
                        {due.text}
                    </p>
                ) : null}
            </div>
            {media}
            {children}
        </div>
    );
}

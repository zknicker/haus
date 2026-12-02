import { Card } from '@heroui/react';
import {
    Cancel01Icon,
    CheckmarkCircle02Icon,
    Undo02Icon,
} from '@hugeicons-pro/core-stroke-rounded';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { Icon } from '../../components/ui/icon.tsx';
import { cn } from '../../lib/utils.ts';
import { DecisionChatOptions } from './decision-chat-options.tsx';
import { DecisionMedia } from './decision-media.tsx';
import type { Decision } from './decisions.fixture.ts';

export type ChatDecisionState =
    | { kind: 'answered'; answer: string }
    | { kind: 'closed'; reason: string }
    | { kind: 'open' }
    | { kind: 'withdrawn' };

export function DecisionChatCard({
    addressee,
    captainAvatar,
    decision,
    isAddressee,
    onAnswer,
    onSomethingElse,
    state,
}: {
    addressee: string;
    captainAvatar?: string | null;
    decision: Decision;
    isAddressee: boolean;
    onAnswer: (answer: string) => void;
    onSomethingElse?: () => void;
    state: ChatDecisionState;
}) {
    if (state.kind !== 'open') {
        return <ClosedDecision addressee={addressee} decision={decision} state={state} />;
    }
    return (
        <div className="flex max-w-xl flex-col gap-2">
            <Card aria-label={`Decision for ${addressee}`}>
                <Card.Header className="gap-1">
                    <Card.Title className="text-base font-semibold">{decision.question}</Card.Title>
                    <Card.Description className="text-sm" data-selectable-text="">
                        {decision.evidence}
                    </Card.Description>
                </Card.Header>
                <Card.Content className="gap-3">
                    {decision.media ? <DecisionMedia media={decision.media} /> : null}
                    <DecisionChatOptions
                        interactive={isAddressee}
                        onAnswer={onAnswer}
                        onSomethingElse={onSomethingElse ?? (() => undefined)}
                        options={decision.options}
                    />
                </Card.Content>
                <Card.Footer className="text-muted gap-1.5 text-xs">
                    <span>For {addressee}</span>
                    {decision.due ? (
                        <>
                            <span aria-hidden="true">·</span>
                            <span className={cn(decision.due === 'past' && 'text-danger')}>
                                {decision.due === 'past' ? 'Past due' : 'Due tonight'}
                            </span>
                        </>
                    ) : null}
                </Card.Footer>
            </Card>
            <p className="text-muted flex items-center gap-2 ps-1 text-sm">
                <EntityAvatar name={decision.captain} size={18} src={captainAvatar ?? null} />
                {isAddressee ? 'Waiting for your answer' : `Waiting for ${addressee}`}
            </p>
        </div>
    );
}

function ClosedDecision({
    addressee,
    decision,
    state,
}: {
    addressee: string;
    decision: Decision;
    state: Exclude<ChatDecisionState, { kind: 'open' }>;
}) {
    const outcome = closedOutcome(state, addressee, decision.captain);
    return (
        <Card aria-label={`Decision: ${outcome.text}`} className="max-w-xl" variant="secondary">
            <Card.Content className="flex-row items-start gap-2.5 text-sm">
                <Icon
                    aria-hidden="true"
                    className="text-muted mt-0.5 shrink-0"
                    icon={outcome.icon}
                    size={16}
                />
                <div className="flex min-w-0 flex-col">
                    <span className="text-foreground truncate">{decision.question}</span>
                    <span className="text-muted">{outcome.text}</span>
                </div>
            </Card.Content>
        </Card>
    );
}

function closedOutcome(
    state: Exclude<ChatDecisionState, { kind: 'open' }>,
    addressee: string,
    captain: string
) {
    switch (state.kind) {
        case 'answered':
            return { icon: CheckmarkCircle02Icon, text: `${addressee} answered: ${state.answer}` };
        case 'withdrawn':
            return { icon: Undo02Icon, text: `Withdrawn by ${captain}` };
        case 'closed':
            return { icon: Cancel01Icon, text: `Closed: ${state.reason}` };
    }
}

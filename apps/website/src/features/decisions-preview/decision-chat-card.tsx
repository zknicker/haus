import { Card } from '@heroui/react';
import {
    Cancel01Icon,
    CheckmarkCircle02Icon,
    MinusSignCircleIcon,
    Undo02Icon,
} from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { cn } from '../../lib/utils.ts';
import { DecisionActions } from './decision-actions.tsx';
import { DecisionDue } from './decision-due.tsx';
import { DecisionMedia } from './decision-media.tsx';
import { captainTint } from './decision-motion.ts';
import { DecisionReply } from './decision-reply.tsx';
import type { Decision } from './decisions.fixture.ts';

export type ChatDecisionState =
    | { kind: 'answered'; answer: string }
    | { kind: 'closed'; reason: string }
    | { kind: 'open' }
    | { kind: 'skipped'; reason: string }
    | { kind: 'withdrawn' };

export function DecisionChatCard({
    addressee,
    decision,
    isAddressee,
    isSkipping,
    onAnswer,
    onSkip,
    onSkippingChange,
    state,
}: {
    addressee: string;
    decision: Decision;
    isAddressee: boolean;
    isSkipping?: boolean;
    onAnswer: (answer: string) => void;
    onSkip: (reason: string) => void;
    onSkippingChange?: (open: boolean) => void;
    state: ChatDecisionState;
}) {
    const [replying, setReplying] = React.useState(false);
    if (state.kind !== 'open') {
        return <ClosedDecision addressee={addressee} decision={decision} state={state} />;
    }
    return (
        <Card
            aria-label={`Decision for ${addressee}`}
            className="decision-card group/decision max-w-xl"
        >
            <Card.Header
                className={cn(
                    'flex-row items-center gap-2 px-3 py-2 text-sm',
                    captainTint(decision.captain)
                )}
            >
                <span className="text-muted">Decision</span>
                <span className="text-foreground font-medium">for {addressee}</span>
                <span className="ms-auto">
                    <DecisionDue due={decision.due} />
                </span>
            </Card.Header>
            <Card.Content className="gap-3">
                <Card.Title className="text-base font-medium">{decision.question}</Card.Title>
                <p className="text-foreground text-sm" data-selectable-text="">
                    {decision.evidence}
                </p>
                {decision.media ? <DecisionMedia media={decision.media} /> : null}
            </Card.Content>
            <Card.Footer className="flex-col items-stretch gap-3">
                {isAddressee ? (
                    <>
                        <DecisionActions
                            isReplying={replying}
                            isSelected
                            isSkipping={isSkipping}
                            onAnswer={onAnswer}
                            onReply={() => setReplying((open) => !open)}
                            onSkip={onSkip}
                            onSkippingChange={onSkippingChange}
                            options={decision.options}
                        />
                        {replying ? (
                            <DecisionReply
                                autoFocus
                                onSend={onAnswer}
                                placeholder="Answer in your own words…"
                            />
                        ) : null}
                    </>
                ) : (
                    <ReadOnlyOptions addressee={addressee} options={decision.options} />
                )}
            </Card.Footer>
        </Card>
    );
}

function ReadOnlyOptions({
    addressee,
    options,
}: {
    addressee: string;
    options: readonly string[];
}) {
    return (
        <div className="flex flex-col gap-2">
            <ol className="text-muted flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {options.map((option, index) => (
                    <li className={cn(index === 0 && 'text-foreground')} key={option}>
                        {index + 1}. {option}
                    </li>
                ))}
            </ol>
            <p className="text-muted text-sm">Only {addressee} can answer.</p>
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
            return { icon: CheckmarkCircle02Icon, text: `${addressee} chose ${state.answer}` };
        case 'skipped':
            return { icon: MinusSignCircleIcon, text: `${addressee} skipped: ${state.reason}` };
        case 'withdrawn':
            return { icon: Undo02Icon, text: `Withdrawn by ${captain}` };
        case 'closed':
            return { icon: Cancel01Icon, text: `Closed: ${state.reason}` };
    }
}

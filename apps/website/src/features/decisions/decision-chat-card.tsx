import type { Decision } from '@haus/api';
import { Card } from '@heroui/react';
import {
    Cancel01Icon,
    CheckmarkCircle02Icon,
    Undo02Icon,
} from '@hugeicons-pro/core-stroke-rounded';
import type * as React from 'react';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { Icon } from '../../components/ui/icon.tsx';
import { cn } from '../../lib/utils.ts';
import { type ClosedDecision, decisionDueText } from './decision-copy.ts';

export function OpenDecisionChatCard({
    addressee,
    asker,
    children,
    decision,
    feedback,
    isAddressee,
    media,
}: {
    addressee: string;
    asker: { avatarUrl: string | null; name: string };
    children: React.ReactNode;
    decision: Decision;
    feedback: string | null;
    isAddressee: boolean;
    media: React.ReactNode;
}) {
    const due = decisionDueText(decision.dueAt);
    return (
        <div className="flex max-w-xl flex-col gap-2 pt-1.5">
            <Card aria-label={`Decision for ${addressee}`} className="decision-card">
                <Card.Header>
                    <Card.Title>{decision.question}</Card.Title>
                    <Card.Description data-selectable-text="">{decision.evidence}</Card.Description>
                </Card.Header>
                <Card.Content>
                    {media}
                    {children}
                </Card.Content>
                <Card.Footer>
                    <p className="text-muted flex gap-1.5 text-xs">
                        <span>For {addressee}</span>
                        {due ? (
                            <>
                                <span aria-hidden="true">·</span>
                                <span className={cn(due.past && 'text-danger')}>{due.text}</span>
                            </>
                        ) : null}
                    </p>
                </Card.Footer>
            </Card>
            <p className="text-muted flex items-center gap-2 ps-1 text-sm" role="status">
                {feedback ?? (
                    <>
                        <EntityAvatar name={asker.name} size={18} src={asker.avatarUrl} />
                        {isAddressee ? 'Waiting for your answer' : `Waiting for ${addressee}`}
                    </>
                )}
            </p>
        </div>
    );
}

export function ClosedDecisionLine({
    decision,
    outcome,
}: {
    decision: ClosedDecision;
    outcome: string;
}) {
    return (
        <Card
            aria-label={`Decision: ${outcome}`}
            className="decision-line mt-1.5 max-w-xl"
            variant="secondary"
        >
            <Card.Content className="flex-row items-start">
                <Icon
                    aria-hidden="true"
                    className="text-muted mt-0.5 shrink-0"
                    icon={closedIcons[decision.status]}
                    size={16}
                />
                <div className="flex min-w-0 flex-col">
                    <span className="text-foreground truncate">{decision.question}</span>
                    <span className="text-muted">{outcome}</span>
                </div>
            </Card.Content>
        </Card>
    );
}

const closedIcons = {
    answered: CheckmarkCircle02Icon,
    closed: Cancel01Icon,
    withdrawn: Undo02Icon,
} as const;

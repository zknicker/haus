import type { Decision } from '@haus/api';
import { Card } from '@heroui/react';
import type * as React from 'react';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { cn } from '../../lib/utils.ts';
import { decisionDueText } from './decision-copy.ts';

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
        <div className="decision-surface flex w-full flex-col gap-2 pt-1.5">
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

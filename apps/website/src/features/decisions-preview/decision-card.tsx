import { Card, Link } from '@heroui/react';
import { ArrowUpRight01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { Icon } from '../../components/ui/icon.tsx';
import { cn } from '../../lib/utils.ts';
import { DecisionActions } from './decision-actions.tsx';
import { DecisionMedia } from './decision-media.tsx';
import { captainTint } from './decision-motion.ts';
import { DecisionReply } from './decision-reply.tsx';
import type { Decision } from './decisions.fixture.ts';
import { useDecisionCaptain } from './use-decision-captain.ts';

export function DecisionCard({
    decision,
    isSelected,
    onAnswer,
    onSkip,
    onSnooze,
    threadHref,
}: {
    decision: Decision;
    isSelected: boolean;
    onAnswer: (answer: string) => void;
    onSkip: () => void;
    onSnooze: () => void;
    threadHref: string;
}) {
    const captain = useDecisionCaptain(decision.captain);
    const [replying, setReplying] = React.useState(false);
    return (
        <Card
            aria-current={isSelected ? 'true' : undefined}
            aria-label={decision.question}
            className="decision-card group/decision"
        >
            <Card.Header
                className={cn(
                    'flex-row items-center gap-2.5 px-3 py-2.5',
                    captainTint(decision.captain)
                )}
            >
                <EntityAvatar name={captain.name} size={20} src={captain.avatarUrl} />
                <Card.Title className="text-base font-medium">{decision.question}</Card.Title>
            </Card.Header>
            <Card.Content className="gap-3">
                <div className="text-muted flex items-center justify-between gap-3 text-sm">
                    <span className="truncate">
                        {decision.crewTask
                            ? `${captain.name}'s crew · ${decision.crewTask}`
                            : captain.name}{' '}
                        · {decision.age}
                    </span>
                    <Link className="text-muted shrink-0 text-sm" href={threadHref}>
                        Thread
                        <Icon aria-hidden="true" icon={ArrowUpRight01Icon} size={14} />
                    </Link>
                </div>
                <p className="text-foreground text-sm" data-selectable-text="">
                    {decision.evidence}
                </p>
                {decision.media ? <DecisionMedia media={decision.media} /> : null}
            </Card.Content>
            <Card.Footer className="flex-col items-stretch gap-3">
                <DecisionActions
                    isReplying={replying}
                    isSelected={isSelected}
                    onAnswer={onAnswer}
                    onReply={() => setReplying((open) => !open)}
                    onSkip={onSkip}
                    onSnooze={onSnooze}
                    options={decision.options}
                />
                {replying ? (
                    <DecisionReply
                        autoFocus
                        onSend={onAnswer}
                        placeholder={`Reply to ${captain.name}…`}
                    />
                ) : null}
            </Card.Footer>
        </Card>
    );
}

import type { DecisionAnswer, OpenDecision } from '@haus/api';
import { Card, Chip, Link } from '@heroui/react';
import { ArrowUpRight01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { Icon } from '../../components/ui/icon.tsx';
import { useAgentMark } from '../../hooks/members/use-agents.ts';
import { formatRelativeTime } from '../../lib/format.ts';
import { cn } from '../../lib/utils.ts';
import { decisionDueText, decisionSourceText } from './decision-copy.ts';
import { DecisionInboxActions } from './decision-inbox-actions.tsx';
import { DecisionMedia } from './decision-media.tsx';
import { askerTint } from './decision-motion.ts';
import { DecisionTextAnswer } from './decision-text-answer.tsx';

export function DecisionInboxCard({
    chatHref,
    entry,
    feedback,
    isSelected,
    onAnswer,
}: {
    chatHref: string;
    entry: OpenDecision;
    feedback: string | null;
    isSelected: boolean;
    onAnswer: (answer: DecisionAnswer) => void;
}) {
    const { decision, message, source } = entry;
    const asker = useAgentMark(message.serverId, decision.askerAgentId);
    const askerName = asker?.displayName ?? 'Captain';
    const [writing, setWriting] = React.useState(false);
    const due = decisionDueText(decision.dueAt);
    return (
        <Card
            aria-current={isSelected ? 'true' : undefined}
            aria-label={decision.question}
            className="decision-card group/decision"
        >
            <Card.Header
                className={cn(
                    'flex-row items-center gap-2.5 px-3 py-2.5',
                    askerTint(decision.askerAgentId)
                )}
            >
                <EntityAvatar name={askerName} size={20} src={asker?.avatarUrl ?? null} />
                <Card.Title className="min-w-0 flex-1 text-base font-medium">
                    {decision.question}
                </Card.Title>
                {due ? (
                    <Chip color={due.past ? 'danger' : 'warning'} size="sm" variant="soft">
                        {due.text}
                    </Chip>
                ) : null}
            </Card.Header>
            <Card.Content className="gap-3">
                <div className="text-muted flex items-center justify-between gap-3 text-sm">
                    <span className="truncate">
                        {decisionSourceText(source, askerName)} ·{' '}
                        {formatRelativeTime(decision.createdAt)}
                    </span>
                    <Link className="text-muted shrink-0 text-sm" href={chatHref}>
                        Open chat
                        <Icon aria-hidden="true" icon={ArrowUpRight01Icon} size={14} />
                    </Link>
                </div>
                <p className="text-foreground text-sm" data-selectable-text="">
                    {decision.evidence}
                </p>
                <DecisionMedia message={message} />
            </Card.Content>
            <Card.Footer className="flex-col items-stretch gap-3">
                <DecisionInboxActions
                    isSelected={isSelected}
                    isWriting={writing}
                    onAnswer={(optionIndex) => onAnswer({ kind: 'option', optionIndex })}
                    onSomethingElse={() => setWriting((open) => !open)}
                    options={decision.options}
                    recommendedIndex={decision.recommendedIndex}
                />
                {writing ? (
                    <DecisionTextAnswer
                        isPending={false}
                        onSend={(text) => onAnswer({ kind: 'text', text })}
                        placeholder={`Answer ${askerName}`}
                    />
                ) : null}
                {feedback ? (
                    <p className="text-muted text-sm" role="status">
                        {feedback}
                    </p>
                ) : null}
            </Card.Footer>
        </Card>
    );
}

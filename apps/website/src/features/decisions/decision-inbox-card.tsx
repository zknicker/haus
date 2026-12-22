import type { DecisionAnswer, OpenDecision } from '@haus/api';
import { Card, Chip, Link } from '@heroui/react';
import * as React from 'react';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { decisionDraftKey } from '../../hooks/decisions/use-answer-decision.ts';
import { useAgentMark } from '../../hooks/members/use-agents.ts';
import { useFieldDraft } from '../../hooks/use-field-draft.ts';
import { formatRelativeTime } from '../../lib/format.ts';
import { issueRoute } from '../servers/server-routes.ts';
import { decisionDueText, decisionSourceText } from './decision-copy.ts';
import { DecisionInboxActions } from './decision-inbox-actions.tsx';
import { DecisionMedia } from './decision-media.tsx';
import { askerTint } from './decision-motion.ts';
import { DecisionTextAnswer } from './decision-text-answer.tsx';
import { OpenChatLink } from './open-chat-link.tsx';

export function DecisionInboxCard({
    chatHref,
    entry,
    feedback,
    isSelected,
    onAnswer,
    serverSlug,
}: {
    chatHref: string;
    entry: OpenDecision;
    feedback: string | null;
    isSelected: boolean;
    onAnswer: (answer: DecisionAnswer) => void;
    serverSlug: string;
}) {
    const { decision, message, source } = entry;
    const asker = useAgentMark(message.serverId, decision.askerAgentId);
    const askerName = asker?.displayName ?? 'Captain';
    const { isEditing } = useFieldDraft(decisionDraftKey(decision.id), '');
    const [opened, setOpened] = React.useState<boolean>();
    const writing = opened ?? isEditing;
    const due = decisionDueText(decision.dueAt);
    return (
        <Card
            aria-current={isSelected ? 'true' : undefined}
            aria-label={decision.question}
            className="decision-card decision-card--banded group/decision"
        >
            <Card.Header data-tint={askerTint(decision.askerAgentId)}>
                <EntityAvatar name={askerName} size={20} src={asker?.avatarUrl ?? null} />
                <Card.Title className="min-w-0 flex-1">
                    <span className="text-base">{decision.question}</span>
                </Card.Title>
                {due ? (
                    <Chip color={due.past ? 'danger' : 'warning'} size="sm" variant="soft">
                        <span className="text-base">{due.text}</span>
                    </Chip>
                ) : null}
            </Card.Header>
            <Card.Content>
                <div className="text-muted flex items-center justify-between gap-3 text-base">
                    <span className="truncate">
                        {decisionSourceText(source, askerName)}
                        {source.issueCode ? (
                            <>
                                {' · '}
                                <Link href={issueRoute(serverSlug, source.issueCode)}>
                                    {source.issueCode}
                                </Link>
                            </>
                        ) : null}
                        {' · '}
                        {formatRelativeTime(decision.createdAt)}
                    </span>
                    <OpenChatLink href={chatHref} />
                </div>
                <p className="text-foreground text-base" data-selectable-text="">
                    {decision.evidence}
                </p>
                <DecisionMedia message={message} />
            </Card.Content>
            <Card.Footer>
                <DecisionInboxActions
                    isSelected={isSelected}
                    isWriting={writing}
                    onAnswer={(optionIndex) => onAnswer({ kind: 'option', optionIndex })}
                    onSomethingElse={() => setOpened(!writing)}
                    options={decision.options}
                    recommendedIndex={decision.recommendedIndex}
                />
                {writing ? (
                    <DecisionTextAnswer
                        autoFocus={opened === true}
                        decisionId={decision.id}
                        onSend={(text) => onAnswer({ kind: 'text', text })}
                        placeholder={`Answer ${askerName}`}
                    />
                ) : null}
                {feedback ? (
                    <p className="text-muted text-base" role="status">
                        {feedback}
                    </p>
                ) : null}
            </Card.Footer>
        </Card>
    );
}

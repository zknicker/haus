import type { Decision, DecisionAnswer } from '@haus/api';
import { Button } from '@heroui/react';
import * as React from 'react';
import { requestChatComposerFocus } from '../../commands/chat-composer-focus.ts';
import {
    type DecisionAnswerFailure,
    decisionDraftKey,
    useAnswerDecision,
} from '../../hooks/decisions/use-answer-decision.ts';
import { useAgentMark } from '../../hooks/members/use-agents.ts';
import { useHumanDirectory } from '../../hooks/servers/use-human-directory.ts';
import { useFieldDraft } from '../../hooks/use-field-draft.ts';
import { useInlineFailure } from '../../lib/use-inline-failure.ts';
import { OpenDecisionChatCard } from './decision-chat-card.tsx';
import { decisionAnswerFailureCopy } from './decision-copy.ts';
import { DecisionButtons, DecisionOptionSummary } from './decision-options.tsx';
import { DecisionTextAnswer } from './decision-text-answer.tsx';
import { ResolvedDecision } from './resolved-decision.tsx';

interface AnswerAttempt {
    decisionId: string;
    failure: DecisionAnswerFailure | null;
}

export function MessageDecision({
    decision,
    media,
    serverId,
    viewerUserId,
}: {
    decision: Decision;
    media: React.ReactNode;
    serverId: string;
    viewerUserId: string | undefined;
}) {
    const humans = useHumanDirectory(serverId);
    const askerMark = useAgentMark(serverId, decision.askerAgentId);
    const answer = useAnswerDecision(serverId);
    const { fail } = useInlineFailure();
    const [latest, setLatest] = React.useState<AnswerAttempt | null>(null);
    const attempt = latest?.decisionId === decision.id ? latest : null;
    const addressee = humans.name(decision.addresseeUserId);
    const asker = askerMark?.displayName ?? 'Captain';
    if (decision.status !== 'open') {
        return <ResolvedDecision addressee={addressee} asker={asker} decision={decision} />;
    }
    if (attempt && attempt.failure === null) {
        return (
            <ResolvedDecision
                addressee={addressee}
                asker={asker}
                decision={{ question: decision.question, status: 'answered' }}
            />
        );
    }
    const send = (value: DecisionAnswer) => {
        setLatest({ decisionId: decision.id, failure: null });
        requestChatComposerFocus();
        void answer(decision, value).then((failure) => {
            setLatest({ decisionId: decision.id, failure });
            if (failure) {
                fail(new Error(decisionAnswerFailureCopy[failure]));
            }
        });
    };
    return (
        <OpenDecisionChatCard addressee={addressee} decision={decision} media={media}>
            {viewerUserId === decision.addresseeUserId ? (
                <AddresseeDecision
                    asker={asker}
                    decision={decision}
                    failure={attempt?.failure ?? null}
                    key={decision.id}
                    onAnswer={send}
                />
            ) : (
                <>
                    <DecisionOptionSummary
                        options={decision.options}
                        recommendedIndex={decision.recommendedIndex}
                    />
                    <p className="text-muted text-sm">Waiting for {addressee}</p>
                </>
            )}
        </OpenDecisionChatCard>
    );
}

function AddresseeDecision({
    asker,
    decision,
    failure,
    onAnswer,
}: {
    asker: string;
    decision: Extract<Decision, { status: 'open' }>;
    failure: DecisionAnswerFailure | null;
    onAnswer: (value: DecisionAnswer) => void;
}) {
    const draft = useFieldDraft(decisionDraftKey(decision.id), '');
    const [opened, setOpened] = React.useState<boolean>();
    const [feedback, setFeedback] = React.useState(failure);
    return (
        <>
            {(opened ?? draft.isEditing) ? (
                <div className="flex min-w-0 flex-col items-start gap-1">
                    <DecisionTextAnswer
                        autoFocus={opened === true}
                        decisionId={decision.id}
                        onSend={(text) => onAnswer({ kind: 'text', text })}
                        placeholder={`Reply to ${asker}`}
                    />
                    <Button
                        onPress={() => {
                            draft.revert();
                            setOpened(false);
                            setFeedback(null);
                        }}
                        size="sm"
                        variant="ghost"
                    >
                        Cancel
                    </Button>
                </div>
            ) : (
                <DecisionButtons
                    onAnswer={(optionIndex) => onAnswer({ kind: 'option', optionIndex })}
                    onWrite={() => {
                        setOpened(true);
                        setFeedback(null);
                    }}
                    options={decision.options}
                    recommendedIndex={decision.recommendedIndex}
                />
            )}
            {feedback ? (
                <p className="text-danger text-sm" role="alert">
                    {decisionAnswerFailureCopy[feedback]}
                </p>
            ) : null}
        </>
    );
}

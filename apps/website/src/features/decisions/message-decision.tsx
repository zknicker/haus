import type { Decision } from '@haus/api';
import { Button } from '@heroui/react';
import * as React from 'react';
import { useAnswerDecision } from '../../hooks/decisions/use-answer-decision.ts';
import { useAgentMark } from '../../hooks/members/use-agents.ts';
import { useHumanDirectory } from '../../hooks/servers/use-human-directory.ts';
import { OpenDecisionChatCard } from './decision-chat-card.tsx';
import { decisionAnswerFailureCopy } from './decision-copy.ts';
import { DecisionButtons, DecisionOptionSummary } from './decision-options.tsx';
import { DecisionTextAnswer } from './decision-text-answer.tsx';
import { ResolvedDecision } from './resolved-decision.tsx';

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
    const addressee = humans.name(decision.addresseeUserId);
    const asker = askerMark?.displayName ?? 'Captain';
    if (decision.status !== 'open') {
        return <ResolvedDecision addressee={addressee} asker={asker} decision={decision} />;
    }
    return (
        <OpenDecisionChatCard addressee={addressee} decision={decision} media={media}>
            {viewerUserId === decision.addresseeUserId ? (
                <AddresseeDecision
                    asker={asker}
                    decision={decision}
                    key={decision.id}
                    serverId={serverId}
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
    serverId,
}: {
    asker: string;
    decision: Extract<Decision, { status: 'open' }>;
    serverId: string;
}) {
    const { answer, isPending } = useAnswerDecision(serverId);
    const [writing, setWriting] = React.useState(false);
    const [feedback, setFeedback] = React.useState<string | null>(null);
    const [sent, setSent] = React.useState(false);
    const send = (value: Parameters<typeof answer>[1]) => {
        setFeedback(null);
        void answer(decision, value).then((failure) => {
            if (failure === null) {
                setSent(true);
            } else {
                setFeedback(decisionAnswerFailureCopy[failure]);
            }
        });
    };
    const busy = isPending || sent;
    return (
        <>
            {writing ? (
                <div className="flex min-w-0 flex-col items-start gap-1">
                    <DecisionTextAnswer
                        isPending={busy}
                        onSend={(text) => send({ kind: 'text', text })}
                        placeholder={`Reply to ${asker}`}
                    />
                    <Button
                        isDisabled={busy}
                        onPress={() => {
                            setWriting(false);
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
                    isDisabled={busy}
                    onAnswer={(optionIndex) => send({ kind: 'option', optionIndex })}
                    onWrite={() => {
                        setWriting(true);
                        setFeedback(null);
                    }}
                    options={decision.options}
                    recommendedIndex={decision.recommendedIndex}
                />
            )}
            {feedback ? (
                <p className="text-danger text-sm" role="alert">
                    {feedback}
                </p>
            ) : null}
        </>
    );
}

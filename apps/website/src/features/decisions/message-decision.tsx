import type { Decision } from '@haus/api';
import * as React from 'react';
import { useAnswerDecision } from '../../hooks/decisions/use-answer-decision.ts';
import { useAgentMark } from '../../hooks/members/use-agents.ts';
import { useChatMessage } from '../../hooks/servers/use-chat-message.ts';
import { useHumanDirectory } from '../../hooks/servers/use-human-directory.ts';
import { OpenDecisionChatCard } from './decision-chat-card.tsx';
import {
    type ClosedDecision,
    closedDecisionOutcome,
    closedDecisionText,
    decisionAnswerFailureCopy,
} from './decision-copy.ts';
import { DecisionOptionList, DecisionOptionSummary } from './decision-options.tsx';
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
    const asker = {
        avatarUrl: askerMark?.avatarUrl ?? null,
        name: askerMark?.displayName ?? 'Captain',
    };
    if (decision.status !== 'open') {
        return (
            <ClosedMessageDecision
                addressee={addressee}
                asker={asker.name}
                decision={decision}
                serverId={serverId}
            />
        );
    }
    return viewerUserId === decision.addresseeUserId ? (
        <AddresseeDecision
            addressee={addressee}
            asker={asker}
            decision={decision}
            media={media}
            serverId={serverId}
        />
    ) : (
        <OpenDecisionChatCard
            addressee={addressee}
            asker={asker}
            decision={decision}
            feedback={null}
            isAddressee={false}
            media={media}
        >
            <DecisionOptionSummary
                options={decision.options}
                recommendedIndex={decision.recommendedIndex}
            />
        </OpenDecisionChatCard>
    );
}

function AddresseeDecision({
    addressee,
    asker,
    decision,
    media,
    serverId,
}: {
    addressee: string;
    asker: { avatarUrl: string | null; name: string };
    decision: Decision;
    media: React.ReactNode;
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
    return (
        <OpenDecisionChatCard
            addressee={addressee}
            asker={asker}
            decision={decision}
            feedback={feedback}
            isAddressee
            media={media}
        >
            <DecisionOptionList
                isDisabled={isPending || sent}
                onAnswer={(optionIndex) => send({ kind: 'option', optionIndex })}
                onSomethingElse={() => setWriting(true)}
                options={decision.options}
                recommendedIndex={decision.recommendedIndex}
            />
            {writing ? (
                <DecisionTextAnswer
                    isPending={isPending || sent}
                    onSend={(text) => send({ kind: 'text', text })}
                    placeholder={`Answer ${asker.name}`}
                />
            ) : null}
        </OpenDecisionChatCard>
    );
}

function ClosedMessageDecision({
    addressee,
    asker,
    decision,
    serverId,
}: {
    addressee: string;
    asker: string;
    decision: ClosedDecision;
    serverId: string;
}) {
    const freeAnswerId =
        decision.status === 'answered' && decision.answerOptionIndex === null
            ? decision.answerMessageId
            : null;
    const freeAnswer = useChatMessage(serverId, decision.chatId, freeAnswerId ?? '', {
        enabled: freeAnswerId !== null,
    })?.message?.content;
    const names = { addressee, asker, freeAnswer };
    return (
        <ResolvedDecision
            {...closedDecisionOutcome(decision, names)}
            decision={decision}
            label={`Decision: ${closedDecisionText(decision, names)}`}
        />
    );
}

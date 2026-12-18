import type { DecisionAnswer, OpenDecision } from '@haus/api';
import * as React from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { serverChatMessageRoute, taskRoute } from '../servers/server-routes.ts';
import { PageColumn } from '../shell/page-column.tsx';
import { DecisionChecklist } from './decision-checklist.tsx';
import { DecisionGreeting } from './decision-greeting.tsx';
import { DecisionStack } from './decision-stack.tsx';
import { linkedDecisionParam } from './inbox-decision-link.ts';
import { useCardScroll } from './use-card-scroll.ts';
import { useDecisionKeys } from './use-decision-keys.ts';
import { type InboxDecision, useInboxDecisions } from './use-inbox-decisions.ts';
import { useLinkedDecision } from './use-linked-decision.ts';

export function DecisionsInbox({ serverId }: { serverId: string }) {
    const { slug = '' } = useParams();
    const [params] = useSearchParams();
    const linkedId = params.get(linkedDecisionParam);
    const { answer, decisions } = useInboxDecisions(serverId);
    const shown = decisions ?? [];
    const open = shown.filter((item) => item.outcome === null);
    const [chosenId, setSelectedId] = React.useState(linkedId);
    const selectedId = inboxSelectedId(shown, chosenId);
    const selected = shown.find((item) => item.entry.decision.id === selectedId);
    const { pageRef, scrollToCard } = useCardScroll(setSelectedId);

    const select = (id: string) => {
        setSelectedId(id);
        scrollToCard(id);
    };
    useLinkedDecision({
        decisionIds: decisions?.map((item) => item.entry.decision.id),
        land: select,
        linkedId,
    });
    const answerDecision = (entry: OpenDecision, value: DecisionAnswer) => {
        const index = open.findIndex((item) => item.entry.decision.id === entry.decision.id);
        setSelectedId((open[index + 1] ?? open[index - 1])?.entry.decision.id ?? null);
        answer(entry, value);
    };

    useDecisionKeys({
        onAnswer: (optionIndex) => {
            if (
                selected &&
                selected.outcome === null &&
                optionIndex < selected.entry.decision.options.length
            ) {
                answerDecision(selected.entry, { kind: 'option', optionIndex });
            }
        },
        onMove: (step) => {
            const index = shown.findIndex((item) => item.entry.decision.id === selectedId);
            const next = shown[Math.min(Math.max(index + step, 0), shown.length - 1)];
            if (next) {
                select(next.entry.decision.id);
            }
        },
    });

    return (
        <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]" ref={pageRef}>
            <PageColumn className="max-w-none">
                <div className="flex w-full max-w-[1180px] items-start gap-14">
                    <div className="sticky top-8 flex w-[360px] shrink-0 flex-col gap-8">
                        <DecisionGreeting
                            askerAgentIds={[
                                ...new Set(open.map((item) => item.entry.decision.askerAgentId)),
                            ]}
                            open={decisions ? open.length : undefined}
                        />
                        {shown.length > 0 ? (
                            <DecisionChecklist
                                decisions={shown}
                                onSelect={select}
                                selectedId={selectedId}
                            />
                        ) : null}
                    </div>
                    <div className="max-w-[680px] min-w-0 flex-1">
                        <DecisionStack
                            chatHref={(entry) => decisionChatHref(slug, entry)}
                            decisions={shown}
                            onAnswer={answerDecision}
                            serverSlug={slug}
                            selectedId={selectedId}
                        />
                    </div>
                </div>
            </PageColumn>
        </div>
    );
}

export function inboxSelectedId(shown: readonly InboxDecision[], chosenId: string | null) {
    if (chosenId !== null) {
        return shown.some((item) => item.entry.decision.id === chosenId) ? chosenId : null;
    }
    return shown.find((item) => item.outcome === null)?.entry.decision.id ?? null;
}

function decisionChatHref(slug: string, { decision, source }: OpenDecision) {
    return source.kind === 'task'
        ? taskRoute(slug, source.taskShortId)
        : serverChatMessageRoute(slug, decision.chatId, decision.messageId);
}

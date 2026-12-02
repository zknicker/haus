import * as React from 'react';
import { PageColumn } from '../shell/page-column.tsx';
import { DecisionChecklist } from './decision-checklist.tsx';
import { DecisionGreeting } from './decision-greeting.tsx';
import { DecisionStack } from './decision-stack.tsx';
import { decisionActions, useDecisions } from './decisions-store.ts';
import type { Decision } from './decisions.fixture.ts';
import { useCardScroll } from './use-card-scroll.ts';
import { useDecisionKeys } from './use-decision-keys.ts';

export function DecisionsHome({
    chatHref,
    forceEmpty,
    initialId,
}: {
    chatHref: (decision: Decision) => string;
    forceEmpty: boolean;
    initialId: string | null;
}) {
    const all = useDecisions();
    const [actedThisVisit, setActedThisVisit] = React.useState<ReadonlySet<string>>(new Set());
    const shown = forceEmpty
        ? []
        : all.filter((decision) => decision.status === 'open' || actedThisVisit.has(decision.id));
    const open = shown.filter((decision) => decision.status === 'open');
    const [selectedId, setSelectedId] = React.useState(initialId ?? open[0]?.id ?? null);
    const [skippingId, setSkippingId] = React.useState<string | null>(null);
    const selected = shown.find((decision) => decision.id === selectedId);
    const { pageRef, scrollToCard } = useCardScroll(setSelectedId);

    const select = (id: string) => {
        setSelectedId(id);
        scrollToCard(id);
    };
    const settle = (decision: Decision, act: () => void) => {
        setActedThisVisit((current) => new Set(current).add(decision.id));
        act();
        const index = open.findIndex((entry) => entry.id === decision.id);
        setSelectedId((open[index + 1] ?? open[index - 1])?.id ?? null);
    };
    const answer = (decision: Decision, text: string) =>
        settle(decision, () => decisionActions.answer(decision.id, text));
    const skip = (decision: Decision, reason: string) =>
        settle(decision, () => decisionActions.skip(decision.id, reason));
    const snooze = (decision: Decision) =>
        settle(decision, () => decisionActions.snooze(decision.id));

    const [landedId] = React.useState(initialId);
    const landOnCard = React.useEffectEvent((id: string) => scrollToCard(id));
    React.useEffect(() => {
        if (landedId) {
            landOnCard(landedId);
        }
    }, [landedId]);

    useDecisionKeys({
        onAnswer: (index) => {
            const option = selected?.options[index];
            if (selected?.status === 'open' && option) {
                answer(selected, option);
            }
        },
        onMove: (step) => {
            const index = shown.findIndex((decision) => decision.id === selectedId);
            const next = shown[Math.min(Math.max(index + step, 0), shown.length - 1)];
            if (next) {
                select(next.id);
            }
        },
        onSkip: () => selected?.status === 'open' && setSkippingId(selected.id),
    });

    return (
        <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]" ref={pageRef}>
            <PageColumn className="max-w-none px-3 pt-1">
                <div className="flex w-full max-w-[1180px] items-start gap-14">
                    <div className="sticky top-1 flex w-[360px] shrink-0 flex-col gap-8">
                        <DecisionGreeting
                            captains={[...new Set(open.map((decision) => decision.captain))]}
                            open={open.length}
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
                            chatHref={chatHref}
                            decisions={shown}
                            onAnswer={answer}
                            onSkip={skip}
                            onSkippingChange={(id, isOpen) => setSkippingId(isOpen ? id : null)}
                            onSnooze={snooze}
                            selectedId={selectedId}
                            skippingId={skippingId}
                        />
                    </div>
                </div>
            </PageColumn>
        </div>
    );
}

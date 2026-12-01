import * as React from 'react';
import { PageColumn } from '../shell/page-column.tsx';
import { DecisionChecklist } from './decision-checklist.tsx';
import { DecisionGreeting } from './decision-greeting.tsx';
import { DecisionStack } from './decision-stack.tsx';
import { decisionActions, useDecisions } from './decisions-store.ts';
import type { Decision } from './decisions.fixture.ts';
import { useCardScroll } from './use-card-scroll.ts';
import { useDecisionKeys } from './use-decision-keys.ts';

export function DecisionsHome({ chatHref }: { chatHref: (id: string) => string }) {
    const all = useDecisions();
    const open = all.filter((decision) => decision.status === 'open');
    const [selectedId, setSelectedId] = React.useState<string | null>(open[0]?.id ?? null);
    const selected = all.find((decision) => decision.id === selectedId);
    const { pageRef, scrollToCard } = useCardScroll(setSelectedId);

    const select = (id: string) => {
        setSelectedId(id);
        scrollToCard(id);
    };
    const advanceFrom = (decision: Decision) => {
        const index = open.findIndex((entry) => entry.id === decision.id);
        const next = open[index + 1] ?? open[index - 1];
        setSelectedId(next?.id ?? null);
    };
    const answer = (decision: Decision, text: string) => {
        decisionActions.start(decision.id, text);
        advanceFrom(decision);
    };
    const skip = (decision: Decision) => {
        decisionActions.skip(decision.id);
        advanceFrom(decision);
    };
    const snooze = (decision: Decision) => {
        decisionActions.snooze(decision.id);
        advanceFrom(decision);
    };

    useDecisionKeys({
        onAnswer: (index) => {
            const option = selected?.options[index];
            if (selected?.status === 'open' && option) {
                answer(selected, option);
            }
        },
        onMove: (step) => {
            const index = all.findIndex((decision) => decision.id === selectedId);
            const next = all[Math.min(Math.max(index + step, 0), all.length - 1)];
            if (next) {
                select(next.id);
            }
        },
        onSkip: () => selected?.status === 'open' && skip(selected),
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
                        <DecisionChecklist
                            decisions={all}
                            onSelect={select}
                            selectedId={selectedId}
                        />
                    </div>
                    <div className="max-w-[680px] min-w-0 flex-1">
                        <DecisionStack
                            chatHref={chatHref}
                            decisions={all}
                            onAnswer={answer}
                            onSkip={skip}
                            onSnooze={snooze}
                            onUndo={(decision) => decisionActions.reopen(decision.id)}
                            selectedId={selectedId}
                        />
                    </div>
                </div>
            </PageColumn>
        </div>
    );
}

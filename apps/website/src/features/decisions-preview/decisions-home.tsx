import { useReducedMotion } from 'motion/react';
import * as React from 'react';
import { DecisionChecklist } from './decision-checklist.tsx';
import { DecisionGreeting } from './decision-greeting.tsx';
import { scrollBehavior } from './decision-motion.ts';
import { DecisionStack } from './decision-stack.tsx';
import { decisionActions, useDecisions } from './decisions-store.ts';
import type { Decision } from './decisions.fixture.ts';
import { useDecisionKeys } from './use-decision-keys.ts';

export function DecisionsHome({ chatHref }: { chatHref: (id: string) => string }) {
    const all = useDecisions();
    const reducedMotion = useReducedMotion();
    const stackRef = React.useRef<HTMLDivElement>(null);
    const open = all.filter((decision) => decision.status === 'open');
    const [selectedId, setSelectedId] = React.useState<string | null>(open[0]?.id ?? null);
    const selected = all.find((decision) => decision.id === selectedId);

    const select = (id: string) => {
        setSelectedId(id);
        const stack = stackRef.current;
        const card = stack?.querySelector<HTMLElement>(`[data-decision-card="${id}"]`);
        if (stack && card) {
            stack.scrollTo({ behavior: scrollBehavior(reducedMotion), top: card.offsetTop - 32 });
        }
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
        <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 gap-14 px-10">
            <div className="flex w-[380px] shrink-0 flex-col gap-8 pt-14">
                <DecisionGreeting
                    captains={[...new Set(open.map((decision) => decision.captain))]}
                    open={open.length}
                />
                <DecisionChecklist decisions={all} onSelect={select} selectedId={selectedId} />
            </div>
            <div
                className="relative min-h-0 min-w-0 flex-1 overflow-y-auto pt-12 [scrollbar-width:none]"
                ref={stackRef}
            >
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
    );
}

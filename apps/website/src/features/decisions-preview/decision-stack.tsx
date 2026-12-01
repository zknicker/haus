import { Card, Link } from '@heroui/react';
import { CheckmarkCircle02Icon } from '@hugeicons-pro/core-stroke-rounded';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Icon } from '../../components/ui/icon.tsx';
import { DecisionCard } from './decision-card.tsx';
import { decisionTransition } from './decision-motion.ts';
import type { Decision } from './decisions.fixture.ts';
import { useMeasuredHeight } from './use-measured-height.ts';

export function DecisionStack({
    chatHref,
    decisions,
    onAnswer,
    onSkip,
    onSnooze,
    onUndo,
    selectedId,
}: {
    chatHref: (id: string) => string;
    decisions: readonly Decision[];
    onAnswer: (decision: Decision, answer: string) => void;
    onSkip: (decision: Decision) => void;
    onSnooze: (decision: Decision) => void;
    onUndo: (decision: Decision) => void;
    selectedId: string | null;
}) {
    return (
        <ol aria-label="Decision cards" className="flex flex-col gap-10 pb-[50vh]">
            {decisions.map((decision) => (
                <li data-decision-card={decision.id} key={decision.id}>
                    <StackItem decision={decision}>
                        {decision.status === 'open' ? (
                            <DecisionCard
                                decision={decision}
                                isSelected={decision.id === selectedId}
                                onAnswer={(answer) => onAnswer(decision, answer)}
                                onSkip={() => onSkip(decision)}
                                onSnooze={() => onSnooze(decision)}
                                threadHref={chatHref(decision.id)}
                            />
                        ) : (
                            <CollapsedDecision
                                decision={decision}
                                href={chatHref(decision.id)}
                                onUndo={() => onUndo(decision)}
                            />
                        )}
                    </StackItem>
                </li>
            ))}
        </ol>
    );
}

function StackItem({ children, decision }: { children: React.ReactNode; decision: Decision }) {
    const reducedMotion = useReducedMotion();
    const { height, ref } = useMeasuredHeight<HTMLDivElement>();
    const transition = decisionTransition(reducedMotion, 0.36);
    return (
        <motion.div
            animate={{ height }}
            className="overflow-hidden"
            initial={false}
            transition={transition}
        >
            <div className="relative p-0.5" ref={ref}>
                <AnimatePresence initial={false} mode="popLayout">
                    <motion.div
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        initial={{ opacity: 0 }}
                        key={decision.status === 'open' ? 'open' : 'done'}
                        transition={decisionTransition(reducedMotion, 0.2)}
                    >
                        {children}
                    </motion.div>
                </AnimatePresence>
            </div>
        </motion.div>
    );
}

function CollapsedDecision({
    decision,
    href,
    onUndo,
}: {
    decision: Decision;
    href: string;
    onUndo: () => void;
}) {
    return (
        <Card aria-label={`${collapsedLabels[decision.status]}: ${decision.question}`}>
            <Card.Content className="flex-row items-center gap-2.5 text-sm">
                <Icon
                    aria-hidden="true"
                    className="text-muted shrink-0"
                    icon={CheckmarkCircle02Icon}
                    size={16}
                />
                <span className="text-muted min-w-0 flex-1 truncate">
                    {collapsedLabels[decision.status]}:{' '}
                    <span className="text-foreground">{decision.question}</span>
                </span>
                {decision.status === 'started' ? (
                    <Link className="shrink-0 text-sm" href={href}>
                        Open
                    </Link>
                ) : (
                    <Link className="shrink-0 text-sm" onPress={onUndo}>
                        Undo
                    </Link>
                )}
            </Card.Content>
        </Card>
    );
}

const collapsedLabels: Record<Decision['status'], string> = {
    open: 'Open',
    skipped: 'Skipped',
    snoozed: 'Reminder tomorrow',
    started: 'Started',
};

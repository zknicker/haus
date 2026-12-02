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
    onSkippingChange,
    onSnooze,
    selectedId,
    skippingId,
}: {
    chatHref: (decision: Decision) => string;
    decisions: readonly Decision[];
    onAnswer: (decision: Decision, answer: string) => void;
    onSkip: (decision: Decision, reason: string) => void;
    onSkippingChange: (id: string, open: boolean) => void;
    onSnooze: (decision: Decision) => void;
    selectedId: string | null;
    skippingId: string | null;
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
                                isSkipping={decision.id === skippingId}
                                onAnswer={(answer) => onAnswer(decision, answer)}
                                onSkip={(reason) => onSkip(decision, reason)}
                                onSkippingChange={(open) => onSkippingChange(decision.id, open)}
                                onSnooze={() => onSnooze(decision)}
                                threadHref={chatHref(decision)}
                            />
                        ) : (
                            <CollapsedDecision decision={decision} href={chatHref(decision)} />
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

function CollapsedDecision({ decision, href }: { decision: Decision; href: string }) {
    const outcome = collapsedOutcome(decision);
    return (
        <Card aria-label={`${outcome}, ${decision.question}`}>
            <Card.Content className="flex-row items-center gap-2.5 text-sm">
                <Icon
                    aria-hidden="true"
                    className="text-muted shrink-0"
                    icon={CheckmarkCircle02Icon}
                    size={16}
                />
                <span className="text-foreground shrink-0">{outcome}</span>
                <span className="text-muted min-w-0 flex-1 truncate">· {decision.question}</span>
                <Link className="shrink-0 text-sm" href={href}>
                    Open chat
                </Link>
            </Card.Content>
        </Card>
    );
}

function collapsedOutcome(decision: Decision) {
    switch (decision.status) {
        case 'answered':
            return `Answered: ${decision.answer ?? ''}`;
        case 'skipped':
            return `Skipped: ${decision.skipReason ?? ''}`;
        case 'snoozed':
            return 'Reminder set for tomorrow';
        case 'open':
            return 'Open';
    }
}

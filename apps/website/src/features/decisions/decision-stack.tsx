import type { DecisionAnswer, OpenDecision } from '@haus/api';
import { Card } from '@heroui/react';
import { Cancel01Icon, CheckmarkCircle02Icon } from '@hugeicons-pro/core-stroke-rounded';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Icon } from '../../components/ui/icon.tsx';
import { DecisionInboxCard } from './decision-inbox-card.tsx';
import { decisionTransition } from './decision-motion.ts';
import { OpenChatLink } from './open-chat-link.tsx';
import type { InboxDecision, InboxOutcome } from './use-inbox-decisions.ts';
import { useMeasuredHeight } from './use-measured-height.ts';

export function DecisionStack({
    chatHref,
    decisions,
    onAnswer,
    serverSlug,
    selectedId,
}: {
    chatHref: (entry: OpenDecision) => string;
    decisions: readonly InboxDecision[];
    onAnswer: (entry: OpenDecision, answer: DecisionAnswer) => void;
    serverSlug: string;
    selectedId: string | null;
}) {
    return (
        <ol aria-label="Decision cards" className="flex flex-col gap-8 pb-[50vh]">
            {decisions.map(({ entry, feedback, outcome }) => (
                <li data-decision-card={entry.decision.id} key={entry.decision.id}>
                    <StackItem isDone={outcome !== null}>
                        {outcome ? (
                            <DecisionOutcome
                                feedback={feedback}
                                href={chatHref(entry)}
                                outcome={outcome}
                                question={entry.decision.question}
                            />
                        ) : (
                            <DecisionInboxCard
                                chatHref={chatHref(entry)}
                                entry={entry}
                                feedback={feedback}
                                isSelected={entry.decision.id === selectedId}
                                onAnswer={(answer) => onAnswer(entry, answer)}
                                serverSlug={serverSlug}
                            />
                        )}
                    </StackItem>
                </li>
            ))}
        </ol>
    );
}

function StackItem({ children, isDone }: { children: React.ReactNode; isDone: boolean }) {
    const reducedMotion = useReducedMotion();
    const { height, ref } = useMeasuredHeight<HTMLDivElement>();
    return (
        <motion.div
            animate={{ height }}
            className="overflow-hidden"
            initial={false}
            transition={decisionTransition(reducedMotion, 0.36)}
        >
            <div className="relative p-0.5" ref={ref}>
                <AnimatePresence initial={false} mode="popLayout">
                    <motion.div
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        initial={{ opacity: 0 }}
                        key={isDone ? 'done' : 'open'}
                        transition={decisionTransition(reducedMotion, 0.2)}
                    >
                        {children}
                    </motion.div>
                </AnimatePresence>
            </div>
        </motion.div>
    );
}

function DecisionOutcome({
    feedback,
    href,
    outcome,
    question,
}: {
    feedback: string | null;
    href: string;
    outcome: InboxOutcome;
    question: string;
}) {
    const text =
        outcome.kind === 'answered' ? `Answered: ${outcome.answer}` : (feedback ?? 'Closed');
    return (
        <Card aria-label={`${text}, ${question}`} className="decision-line">
            <Card.Content className="flex-row items-center">
                <Icon
                    aria-hidden="true"
                    className="text-muted shrink-0"
                    icon={outcome.kind === 'answered' ? CheckmarkCircle02Icon : Cancel01Icon}
                    size={16}
                />
                <span className="text-foreground min-w-0 shrink truncate text-base">{text}</span>
                <span className="text-muted min-w-0 flex-1 truncate text-base">· {question}</span>
                <OpenChatLink href={href} />
            </Card.Content>
        </Card>
    );
}

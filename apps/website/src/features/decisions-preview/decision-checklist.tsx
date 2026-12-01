import { CheckmarkCircle02Icon } from '@hugeicons-pro/core-stroke-rounded';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { Icon } from '../../components/ui/icon.tsx';
import { cn } from '../../lib/utils.ts';
import { decisionTransition } from './decision-motion.ts';
import type { Decision } from './decisions.fixture.ts';
import { useDecisionCaptain } from './use-decision-captain.ts';

export function DecisionChecklist({
    decisions,
    onSelect,
    selectedId,
}: {
    decisions: readonly Decision[];
    onSelect: (id: string) => void;
    selectedId: string | null;
}) {
    return (
        <ul aria-label="Decisions" className="flex flex-col gap-0.5">
            {decisions.map((decision) => (
                <li key={decision.id}>
                    <ChecklistRow
                        decision={decision}
                        isSelected={decision.id === selectedId}
                        onSelect={() => onSelect(decision.id)}
                    />
                </li>
            ))}
        </ul>
    );
}

function ChecklistRow({
    decision,
    isSelected,
    onSelect,
}: {
    decision: Decision;
    isSelected: boolean;
    onSelect: () => void;
}) {
    const captain = useDecisionCaptain(decision.captain);
    const reducedMotion = useReducedMotion();
    const done = decision.status !== 'open';
    return (
        <button
            aria-current={isSelected ? 'true' : undefined}
            className="hover:bg-default/50 relative flex h-10 w-full cursor-[var(--cursor-interactive)] items-center gap-3 rounded-2xl px-2.5 text-start"
            onClick={onSelect}
            type="button"
        >
            {isSelected ? (
                <motion.span
                    aria-hidden="true"
                    className="bg-default absolute inset-0 rounded-2xl"
                    layoutId="decision-checklist-pill"
                    transition={decisionTransition(reducedMotion, 0.28)}
                />
            ) : null}
            <span className="relative z-10 flex size-5 shrink-0 items-center justify-center">
                <AnimatePresence initial={false} mode="popLayout">
                    <motion.span
                        animate={{ opacity: 1, scale: 1 }}
                        className="flex"
                        exit={{ opacity: 0, scale: 0.9 }}
                        initial={{ opacity: 0, scale: 0.9 }}
                        key={done ? 'done' : 'open'}
                        transition={decisionTransition(reducedMotion, 0.24)}
                    >
                        {done ? (
                            <Icon
                                aria-hidden="true"
                                className="text-muted"
                                icon={CheckmarkCircle02Icon}
                                size={20}
                            />
                        ) : (
                            <EntityAvatar name={captain.name} size={20} src={captain.avatarUrl} />
                        )}
                    </motion.span>
                </AnimatePresence>
            </span>
            <span
                className={cn(
                    'relative z-10 min-w-0 truncate text-base line-through transition-[color,text-decoration-color] duration-300',
                    done
                        ? 'text-muted decoration-current'
                        : 'text-foreground decoration-transparent',
                    isSelected && !done && 'font-medium'
                )}
            >
                {decision.question}
            </span>
        </button>
    );
}

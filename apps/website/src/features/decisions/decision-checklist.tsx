import { CheckmarkCircle02Icon } from '@hugeicons-pro/core-stroke-rounded';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { Icon } from '../../components/ui/icon.tsx';
import { useAgentMark } from '../../hooks/members/use-agents.ts';
import { cn } from '../../lib/utils.ts';
import { decisionTransition } from './decision-motion.ts';
import type { InboxDecision } from './use-inbox-decisions.ts';

export function DecisionChecklist({
    decisions,
    onSelect,
    selectedId,
}: {
    decisions: readonly InboxDecision[];
    onSelect: (id: string) => void;
    selectedId: string | null;
}) {
    return (
        <ul aria-label="Decisions" className="flex flex-col gap-0.5">
            {decisions.map((item) => (
                <li key={item.entry.decision.id}>
                    <ChecklistRow
                        isSelected={item.entry.decision.id === selectedId}
                        item={item}
                        onSelect={() => onSelect(item.entry.decision.id)}
                    />
                </li>
            ))}
        </ul>
    );
}

function ChecklistRow({
    isSelected,
    item,
    onSelect,
}: {
    isSelected: boolean;
    item: InboxDecision;
    onSelect: () => void;
}) {
    const { decision, message } = item.entry;
    const asker = useAgentMark(message.serverId, decision.askerAgentId);
    const reducedMotion = useReducedMotion();
    const done = item.outcome !== null;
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
                            <EntityAvatar
                                name={asker?.displayName ?? 'Captain'}
                                size={20}
                                src={asker?.avatarUrl ?? null}
                            />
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

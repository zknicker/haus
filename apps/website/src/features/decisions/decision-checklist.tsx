import { Label, ListBox } from '@heroui/react';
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
        <ListBox
            aria-label="Decisions"
            disallowEmptySelection
            onSelectionChange={(keys) => {
                const [key] = keys === 'all' ? [] : keys;
                if (typeof key === 'string') {
                    onSelect(key);
                }
            }}
            selectedKeys={selectedId ? [selectedId] : []}
            selectionMode="single"
        >
            {decisions.map((item) => (
                <ListBox.Item
                    id={item.entry.decision.id}
                    key={item.entry.decision.id}
                    textValue={item.entry.decision.question}
                >
                    {({ isSelected }) => <ChecklistRow isSelected={isSelected} item={item} />}
                </ListBox.Item>
            ))}
        </ListBox>
    );
}

function ChecklistRow({ isSelected, item }: { isSelected: boolean; item: InboxDecision }) {
    const { decision, message } = item.entry;
    const asker = useAgentMark(message.serverId, decision.askerAgentId);
    const reducedMotion = useReducedMotion();
    const done = item.outcome !== null;
    return (
        <>
            {isSelected ? (
                <motion.span
                    aria-hidden="true"
                    className="bg-default absolute inset-0 rounded-[inherit]"
                    layoutId="decision-checklist-pill"
                    transition={decisionTransition(reducedMotion, 0.28)}
                />
            ) : null}
            <span className="relative z-10 flex size-[20px] shrink-0 items-center justify-center">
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
            <Label
                className={cn(
                    'relative z-10 min-w-0 truncate line-through transition-[color,text-decoration-color] duration-300',
                    done ? 'text-muted decoration-current' : 'decoration-transparent'
                )}
            >
                <span className="text-base">{decision.question}</span>
            </Label>
        </>
    );
}

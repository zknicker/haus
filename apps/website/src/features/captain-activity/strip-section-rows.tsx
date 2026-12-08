import { ItemCardGroup } from '@heroui-pro/react';
import { Separator } from '@heroui/react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import type { ReactNode, Ref } from 'react';
import { springs } from '../../lib/springs.ts';

export const stripRowHeight = 56;

const stripRowTransition = { ...springs.slow, bounce: 0 };

export function stripLayoutKey(ids: readonly string[]): string {
    return ids.length === 0 ? 'empty' : ids.join('\n');
}

export function StripRowList<Row extends { id: string }>({
    emptyLabel,
    listId,
    renderRow,
    rows,
}: {
    emptyLabel: string;
    listId: string;
    renderRow: (row: Row) => ReactNode;
    rows: readonly Row[];
}) {
    const layoutKey = stripLayoutKey(rows.map((row) => row.id));
    return (
        <ItemCardGroup className="item-card-group--strip-rows overflow-hidden">
            <LayoutGroup id={listId}>
                <AnimatePresence initial={false} mode="popLayout">
                    {rows.length === 0 ? (
                        <StripEmptySlot
                            key={`${listId}-empty`}
                            label={emptyLabel}
                            layoutKey={layoutKey}
                        />
                    ) : (
                        rows.map((row, index) => (
                            <StripMotionItem key={row.id} layoutKey={layoutKey}>
                                {index > 0 ? <Separator /> : null}
                                {renderRow(row)}
                            </StripMotionItem>
                        ))
                    )}
                </AnimatePresence>
            </LayoutGroup>
        </ItemCardGroup>
    );
}

export function StripMotionItem({
    children,
    layoutKey,
    ref,
}: {
    children: ReactNode;
    layoutKey: string;
    ref?: Ref<HTMLDivElement>;
}) {
    const shouldReduceMotion = useReducedMotion() === true;

    return (
        <motion.div
            animate={{ opacity: 1, y: 0 }}
            className="min-w-0"
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
            layout={shouldReduceMotion ? false : 'position'}
            layoutDependency={layoutKey}
            ref={ref}
            transition={
                shouldReduceMotion
                    ? { duration: 0 }
                    : { default: stripRowTransition, layout: stripRowTransition }
            }
        >
            {children}
        </motion.div>
    );
}

export function StripEmptySlot({
    label,
    layoutKey,
    ref,
}: {
    label: string;
    layoutKey: string;
    ref?: Ref<HTMLDivElement>;
}) {
    const shouldReduceMotion = useReducedMotion() === true;

    return (
        <motion.div
            animate={{ opacity: 1, y: 0 }}
            className="p-1.5"
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
            layout={shouldReduceMotion ? false : 'position'}
            layoutDependency={layoutKey}
            ref={ref}
            style={{ height: stripRowHeight }}
            transition={
                shouldReduceMotion
                    ? { duration: 0 }
                    : { default: stripRowTransition, layout: stripRowTransition }
            }
        >
            <motion.p
                animate={shouldReduceMotion ? undefined : { opacity: [0.75, 1, 0.75] }}
                className="border-border text-muted flex h-full items-center rounded-xl border border-dashed ps-2.5 text-sm"
                transition={
                    shouldReduceMotion
                        ? undefined
                        : { duration: 4.5, ease: 'easeInOut', repeat: Number.POSITIVE_INFINITY }
                }
            >
                {label}
            </motion.p>
        </motion.div>
    );
}

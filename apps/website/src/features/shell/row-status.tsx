import { Sidebar } from '@heroui-pro/react';
import { Chip } from '@heroui/react';
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';

interface StatusProps {
    children?: ReactNode;
    unreadCount: number;
    working?: ReactNode;
}

export function RowStatus(props: StatusProps) {
    return (
        <Sidebar.MenuChip className="row-status">
            <RowIndicator {...props} />
        </Sidebar.MenuChip>
    );
}

export function RowIndicator({ children, unreadCount, working }: StatusProps) {
    const count = unreadCount > 99 ? '99+' : unreadCount;
    return (
        <AnimatePresence mode="wait">
            {working ? (
                <RowMark key="working">{working}</RowMark>
            ) : unreadCount > 0 ? (
                <RowMark key="unread">
                    <Chip
                        aria-label={`${unreadCount} unread`}
                        className="row-unread"
                        color="default"
                        role="img"
                        size="sm"
                        variant="secondary"
                    >
                        <Chip.Label key={count}>{count}</Chip.Label>
                    </Chip>
                </RowMark>
            ) : children ? (
                <RowMark key="state">{children}</RowMark>
            ) : null}
        </AnimatePresence>
    );
}

function RowMark({ children }: { children: ReactNode }) {
    const present = useIsPresent();
    const reduced = useReducedMotion();
    return (
        <motion.span
            aria-hidden={present ? undefined : true}
            className="row-mark"
            initial={false}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.45, y: 2 }}
            transition={reduced ? { duration: 0 } : { duration: 0.17, ease: [0.55, 0, 0.85, 0.45] }}
        >
            {children}
        </motion.span>
    );
}

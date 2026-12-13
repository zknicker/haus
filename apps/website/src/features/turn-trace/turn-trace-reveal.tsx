import { motion, type Transition, useReducedMotion } from 'motion/react';
import type * as React from 'react';
import { springs } from '../../lib/springs.ts';

export function turnTraceRevealTransition(reducedMotion: boolean | null) {
    if (reducedMotion) {
        return { duration: 0 } satisfies Transition;
    }
    return {
        height: springs.drawer,
        opacity: { duration: 0.18, ease: [0.23, 1, 0.32, 1] },
        y: { duration: 0.26, ease: [0.22, 1, 0.36, 1] },
    } satisfies Transition;
}

export function TurnTraceReveal({
    children,
    className,
    ...props
}: {
    children: React.ReactNode;
    className?: string;
    'data-trace-anchor'?: string;
}) {
    const reducedMotion = useReducedMotion();

    return (
        <motion.div
            animate={{ height: 'auto', opacity: 1, transitionEnd: { overflow: 'visible' }, y: 0 }}
            className={className}
            initial={{ height: 0, opacity: 0, overflow: 'hidden', y: 6 }}
            transition={turnTraceRevealTransition(reducedMotion)}
            {...props}
        >
            {children}
        </motion.div>
    );
}

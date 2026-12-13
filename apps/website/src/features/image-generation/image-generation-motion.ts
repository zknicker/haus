import type { TargetAndTransition, Transition } from 'motion/react';
import type * as React from 'react';

const easeOut = [0.23, 1, 0.32, 1] as const;

const staggerMs = 50;
const maxStaggerMs = 300;

export function imageGenerationEntranceDelay(index: number) {
    return {
        animationDelay: `${Math.min(index * staggerMs, maxStaggerMs)}ms`,
    } satisfies React.CSSProperties;
}

export function imageGenerationReveal(reduceMotion: boolean | null) {
    if (reduceMotion) {
        return {
            animate: { opacity: 1 },
            initial: { opacity: 0 },
            transition: { duration: 0.15, ease: 'linear' },
        } satisfies {
            animate: TargetAndTransition;
            initial: TargetAndTransition;
            transition: Transition;
        };
    }
    return {
        animate: { opacity: 1, scale: 1 },
        initial: { opacity: 0, scale: 1.03 },
        transition: { duration: 0.36, ease: easeOut },
    } satisfies {
        animate: TargetAndTransition;
        initial: TargetAndTransition;
        transition: Transition;
    };
}

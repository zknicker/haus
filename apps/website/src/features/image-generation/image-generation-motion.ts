import type { TargetAndTransition, Transition } from 'motion/react';
import type * as React from 'react';

const easeOut = [0.23, 1, 0.32, 1] as const;

const staggerMs = 50;
const maxStaggerMs = 300;

export function imageGenerationEntranceDelay(index: number): React.CSSProperties {
    return { animationDelay: `${Math.min(index * staggerMs, maxStaggerMs)}ms` };
}

export function imageGenerationReveal(reduceMotion: boolean | null): {
    animate: TargetAndTransition;
    initial: TargetAndTransition;
    transition: Transition;
} {
    if (reduceMotion) {
        return {
            animate: { opacity: 1 },
            initial: { opacity: 0 },
            transition: { duration: 0.15, ease: 'linear' },
        };
    }
    return {
        animate: { opacity: 1, scale: 1 },
        initial: { opacity: 0, scale: 1.03 },
        transition: { duration: 0.36, ease: easeOut },
    };
}

import type { Transition } from 'motion/react';

const calm = [0.22, 1, 0.36, 1] as const;

export function decisionTransition(reducedMotion: boolean | null, duration = 0.32) {
    return (reducedMotion ? { duration: 0 } : { duration, ease: calm }) satisfies Transition;
}

export function scrollBehavior(reducedMotion: boolean | null) {
    return reducedMotion ? 'auto' : 'smooth';
}

const askerTints = ['bg-accent-soft/60', 'bg-success-soft/60', 'bg-default'] as const;

export function askerTint(askerAgentId: string) {
    let hash = 0;
    for (const char of askerAgentId) {
        hash = (hash * 31 + char.charCodeAt(0)) % askerTints.length;
    }
    return askerTints[hash];
}

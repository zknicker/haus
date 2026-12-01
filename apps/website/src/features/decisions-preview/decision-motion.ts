import type { Transition } from 'motion/react';

const calm = [0.22, 1, 0.36, 1] as const;

export function decisionTransition(reducedMotion: boolean | null, duration = 0.32) {
    return (reducedMotion ? { duration: 0 } : { duration, ease: calm }) satisfies Transition;
}

export function scrollBehavior(reducedMotion: boolean | null) {
    return reducedMotion ? 'auto' : 'smooth';
}

export const captainTints: Record<string, string> = {
    Blippy: 'bg-accent-soft/60',
    Tiny: 'bg-success-soft/60',
};

export function captainTint(captain: string) {
    return captainTints[captain] ?? 'bg-default';
}

import type { GeneratedAvatar } from '@haus/api/avatar-generation';

export interface AvatarGenerationSession {
    concept: string;
    run: AvatarGenerationRun | null;
    saved: boolean;
    saveError: string | null;
    saving: boolean;
    staged: string | null;
    variants: readonly AvatarVariant[];
}

export type AvatarGenerationRun =
    | { id: number; status: 'generating' }
    | { error: string; id: number; status: 'failed' };

export interface AvatarVariant {
    avatar: GeneratedAvatar;
    id: string;
}

export const latestRunSlot = 'latest-run';

export type AvatarGenerationAction =
    | { concept: string; type: 'conceptChanged' }
    | { runId: number; type: 'generationStarted' }
    | { avatar: GeneratedAvatar; runId: number; type: 'generationSucceeded' }
    | { error: string; runId: number; type: 'generationFailed' }
    | { slot: string; type: 'staged' }
    | { type: 'saveStarted' }
    | { error: string; type: 'saveFailed' }
    | { type: 'saved' }
    | { type: 'opened' };

export const initialAvatarGenerationSession: AvatarGenerationSession = {
    concept: '',
    run: null,
    saved: false,
    saveError: null,
    saving: false,
    staged: null,
    variants: [],
};

export function avatarGenerationSessionReducer(
    session: AvatarGenerationSession,
    action: AvatarGenerationAction
) {
    switch (action.type) {
        case 'conceptChanged':
            return { ...session, concept: action.concept } satisfies AvatarGenerationSession;
        case 'generationStarted':
            return {
                ...session,
                run: { id: action.runId, status: 'generating' },
                saveError: null,
                staged: latestRunSlot,
            } satisfies AvatarGenerationSession;
        case 'generationSucceeded': {
            if (!isCurrentRun(session, action.runId)) {
                return session;
            }
            const variant = { avatar: action.avatar, id: `variant-${action.runId}` };
            return {
                ...session,
                run: null,
                staged: session.staged === latestRunSlot ? variant.id : session.staged,
                variants: [...session.variants, variant],
            } satisfies AvatarGenerationSession;
        }
        case 'generationFailed':
            if (!isCurrentRun(session, action.runId)) {
                return session;
            }
            return {
                ...session,
                run: { error: action.error, id: action.runId, status: 'failed' },
            } satisfies AvatarGenerationSession;
        case 'staged':
            return (
                session.staged === action.slot
                    ? session
                    : { ...session, saveError: null, staged: action.slot }
            ) satisfies AvatarGenerationSession;
        case 'saveStarted':
            return { ...session, saveError: null, saving: true } satisfies AvatarGenerationSession;
        case 'saveFailed':
            return {
                ...session,
                saveError: action.error,
                saving: false,
            } satisfies AvatarGenerationSession;
        case 'saved':
            return {
                ...session,
                run: null,
                saved: true,
                saving: false,
            } satisfies AvatarGenerationSession;
        case 'opened':
            return (
                session.saved ? initialAvatarGenerationSession : session
            ) satisfies AvatarGenerationSession;
        default:
            return session;
    }
}

export function stagedVariant(session: AvatarGenerationSession) {
    return session.variants.find((variant) => variant.id === session.staged) ?? null;
}

export function sessionSlots(session: AvatarGenerationSession) {
    const slots = session.variants.map((variant) => variant.id);
    return session.run ? [...slots, latestRunSlot] : slots;
}

export function adjacentSlot(session: AvatarGenerationSession, delta: number) {
    const slots = sessionSlots(session);
    if (slots.length < 2) {
        return null;
    }
    const index = Math.max(0, slots.indexOf(session.staged ?? ''));
    return slots[(index + delta + slots.length) % slots.length] ?? null;
}

export function isGenerating(session: AvatarGenerationSession) {
    return session.run?.status === 'generating';
}

function isCurrentRun(session: AvatarGenerationSession, runId: number) {
    return session.run?.status === 'generating' && session.run.id === runId;
}

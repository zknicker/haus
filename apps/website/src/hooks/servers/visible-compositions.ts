import type { CompositionEvent } from '@haus/api';

export function visibleCompositions(
    compositions: CompositionEvent[],
    memberUserIds: string[] | undefined
): CompositionEvent[] {
    if (!memberUserIds) {
        return compositions;
    }

    const current = new Set(memberUserIds);

    return compositions.filter((composition) => current.has(composition.actorUserId));
}

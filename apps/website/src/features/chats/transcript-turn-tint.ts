import type * as React from 'react';
import type { TranscriptRenderContextValue } from './chat-transcript-render-context.tsx';

export function turnTintStyle(color: string | null | undefined) {
    return color ? ({ '--transcript-tint': color } as React.CSSProperties) : undefined;
}

export function ownerAgentColor(context: TranscriptRenderContextValue | null) {
    const agentId = context?.ownerAgentId;

    return agentId
        ? (context.resolveActorProfile?.({ id: agentId, kind: 'agent' })?.color ?? null)
        : null;
}

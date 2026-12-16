import type * as React from 'react';
import { captainInk } from '../agents/captain-ink.ts';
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

export function agentTurnTintStyle(color: string | null | undefined) {
    return color
        ? ({
              '--transcript-tint': color,
              '--captain-ink': captainInk(color),
          } as React.CSSProperties)
        : undefined;
}

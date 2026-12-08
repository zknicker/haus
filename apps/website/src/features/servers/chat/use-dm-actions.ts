import type * as React from 'react';
import { openCaptainProfile } from '../../members/agent-profile/captain-profile-store.ts';
import type { ChatActionRoutes } from './use-channel-actions.tsx';

export interface DmActionTarget {
    agentId: string | null;
    chatId: string | null;
}

export interface DmActions {
    filesAvailable: boolean;
    run: (target: DmActionTarget, key: React.Key) => void;
}

export function useDmActions({ openFiles }: ChatActionRoutes) {
    return {
        filesAvailable: Boolean(openFiles),
        run: ({ agentId, chatId }, key) => {
            if (key === 'profile' && agentId) {
                openCaptainProfile(agentId);
            } else if (key === 'files' && chatId) {
                openFiles?.(chatId);
            }
        },
    } satisfies DmActions;
}

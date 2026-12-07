import type * as React from 'react';
import { openCaptainProfile } from '../../members/agent-profile/captain-profile-store.ts';
import type { ChatActionRoutes } from './use-channel-actions.tsx';

/** The DM a menu opened on; an implicit Agent DM has no chat yet. */
export interface DmActionTarget {
    agentId: string | null;
    chatId: string | null;
}

export interface DmActions {
    filesAvailable: boolean;
    run: (target: DmActionTarget, key: React.Key) => void;
}

/** Every DM menu's actions: the web topbar's •••, the sidebar row, and a desktop tab. Profile opens the Captain profile modal. */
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

import { CheckListIcon } from '@hugeicons-pro/core-stroke-rounded';
import type { AppCommandGroup } from './types.ts';

export function buildClaimCommandGroup({
    setShowClaimsInChat,
    showClaimsInChat,
}: {
    setShowClaimsInChat: (enabled: boolean) => void;
    showClaimsInChat: boolean;
}) {
    return {
        commands: [
            {
                icon: CheckListIcon,
                id: 'claims.show-in-chat',
                keywords: ['claim', 'claims', 'chat', 'show', 'hide', 'transcript'],
                run: () => setShowClaimsInChat(!showClaimsInChat),
                title: showClaimsInChat ? 'Hide claims in chat' : 'Show claims in chat',
            },
        ],
        id: 'claims',
        title: 'Claims',
    } satisfies AppCommandGroup;
}

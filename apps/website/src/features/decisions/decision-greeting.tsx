import type { ServerMemberDirectory } from '@haus/api/membership';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useAgentAppearances } from '../../hooks/members/use-agents.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import { humanDisplayName } from '../servers/human-identity.ts';
import { useServerContext } from '../servers/server-context.ts';
import { decisionTransition } from './decision-motion.ts';

export function DecisionGreeting({
    askerAgentIds,
    open,
}: {
    askerAgentIds: readonly string[];
    open: number | undefined;
}) {
    const { server } = useServerContext();
    const agents = useAgentAppearances(server.id);
    const captains = askerAgentIds.map(
        (id) => agents.find((agent) => agent.id === id)?.displayName ?? 'A Captain'
    );
    const reducedMotion = useReducedMotion();
    const name = hausTrpc.member.list.useQuery(
        { serverId: server.id },
        { ...queryPolicy.syncedSnapshot, select: selectViewerFirstName }
    ).data;
    return (
        <header className="flex flex-col gap-3">
            <h1 className="text-foreground text-4xl font-semibold tracking-tight">
                {greeting()} <span className="text-muted">{name}</span>
            </h1>
            <p className="text-muted min-h-[1lh] text-base">
                {open === undefined ? null : open === 0 ? (
                    'Nothing needs you'
                ) : (
                    <>
                        {joinNames(captains)} {captains.length === 1 ? 'has' : 'have'}{' '}
                        <span className="relative inline-flex overflow-hidden align-bottom">
                            <AnimatePresence initial={false} mode="popLayout">
                                <motion.span
                                    animate={{ opacity: 1, y: 0 }}
                                    className="text-foreground font-medium"
                                    exit={{ opacity: 0, y: -8 }}
                                    initial={{ opacity: 0, y: 8 }}
                                    key={open}
                                    transition={decisionTransition(reducedMotion, 0.28)}
                                >
                                    {countWords[open] ?? String(open)}
                                </motion.span>
                            </AnimatePresence>
                        </span>{' '}
                        {open === 1 ? 'thing' : 'things'} ready for your review.
                    </>
                )}
            </p>
        </header>
    );
}

const countWords = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

function greeting() {
    const hour = new Date().getHours();
    if (hour < 12) {
        return 'Good morning';
    }
    return hour < 18 ? 'Good afternoon' : 'Good evening';
}

function joinNames(names: readonly string[]) {
    if (names.length <= 1) {
        return names[0] ?? 'Your Captains';
    }
    return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

function selectViewerFirstName(directory: ServerMemberDirectory) {
    const viewer = directory.members.find((member) => member.userId === directory.viewerUserId);
    return viewer ? humanDisplayName(viewer).split(' ')[0] : undefined;
}

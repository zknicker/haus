import type { Agent } from '@haus/api';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import { resolveAgentColor } from '../agents/agent-color.ts';
import { startBuddyLooks } from './buddy-looks.ts';

export function WorkingBuddy({
    captainId,
    serverId,
    rowId,
}: {
    captainId: string | null;
    serverId: string;
    rowId: string;
}) {
    const select = React.useCallback(
        (agents: Agent[]) => {
            const captain = agents.find((agent) => agent.id === captainId);
            return captain ? resolveAgentColor(captain) : null;
        },
        [captainId]
    );
    const color = hausTrpc.agent.list.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, select }
    ).data;
    const eyes = React.useRef<SVGGElement>(null);
    React.useEffect(
        () => (eyes.current ? startBuddyLooks(eyes.current, rowId) : undefined),
        [rowId]
    );
    return (
        <svg
            aria-label="Working"
            className="working-buddy"
            role="img"
            viewBox="0 0 16 16"
            width="16"
            height="16"
        >
            <circle cx="8" cy="8" fill={color ?? 'currentColor'} r="8" />
            <g ref={eyes}>
                <path
                    d="M5.54 6.345v3.31M10.46 6.345v3.31"
                    stroke="white"
                    strokeLinecap="round"
                    strokeWidth="2.53"
                />
            </g>
        </svg>
    );
}

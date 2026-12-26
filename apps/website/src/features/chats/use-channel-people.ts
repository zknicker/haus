import * as React from 'react';
import { useAgents } from '../../hooks/members/use-agents.ts';
import { useMembers } from '../../hooks/servers/use-members.ts';
import { humanDisplayName } from '../servers/human-identity.ts';

export interface ChannelPerson {
    avatarUrl: string | null;
    id: string;
    name: string;
}

export interface ChannelPeople {
    captains: readonly ChannelPerson[];
    people: readonly ChannelPerson[];
}

export function useChannelPeople(serverId: string) {
    const agents = useAgents(serverId).data;
    const members = useMembers(serverId).data?.members;
    return React.useMemo(
        () =>
            ({
                captains: (agents ?? []).map(({ avatarUrl, displayName, id }) => ({
                    avatarUrl,
                    id,
                    name: displayName,
                })),
                people: (members ?? []).map((member) => ({
                    avatarUrl: member.avatarUrl,
                    id: member.userId,
                    name: humanDisplayName(member),
                })),
            }) satisfies ChannelPeople,
        [agents, members]
    );
}

export function peopleWhere({ captains, people }: ChannelPeople, keeps: (id: string) => boolean) {
    return {
        captains: captains.filter(({ id }) => keeps(id)),
        people: people.filter(({ id }) => keeps(id)),
    } satisfies ChannelPeople;
}

import type { z } from 'zod';
import type {
    agentChannelCreateSchema,
    agentChannelMembersSchema,
    agentChannelSchema,
} from './agent-directory-schemas.ts';
import { descriptionSuffix, handleList, timezoneSuffix } from './agent-person-render.ts';
import { renderSentReceipt } from './agent-send-receipt.ts';

type AgentChannel = z.infer<typeof agentChannelSchema>;

export function renderChannelRow(channel: AgentChannel) {
    const marks = [
        ...(channel.member ? ["you're in it"] : []),
        ...(channel.archived ? ['archived'] : []),
    ];
    return `#${channel.name}${marks.length > 0 ? ` [${marks.join(', ')}]` : ''} Members: ${handleList(channel.members)}`;
}

export function renderChannelList(channels: readonly AgentChannel[]) {
    if (channels.length === 0) {
        return 'No channels yet.\n';
    }
    return `${[`## Channels (${channels.length})`, ...channels.map(renderChannelRow)].join('\n')}\n`;
}

export function renderChannelCreate(created: z.infer<typeof agentChannelCreateSchema>) {
    if (created.state === 'exists') {
        return renderExistingChannel(created.channel);
    }
    const { channel, message } = created;
    return [
        `Started #${channel.name}. Members: ${handleList(channel.members)}.`,
        renderSentReceipt(`#${channel.name}`, { message, recentUnread: [], state: 'sent' }, {}),
    ].join('\n');
}

export function renderChannelMembers(response: z.infer<typeof agentChannelMembersSchema>) {
    const members = response.members.map((member) => {
        const zone = member.role === 'human' ? timezoneSuffix(member.timezone) : '';
        return `@${member.handle} [${member.role}]${zone}${descriptionSuffix(member.description)}`;
    });
    return [
        `## Channel Members for ${response.target} (${members.length} members)`,
        ...members,
        '',
    ].join('\n');
}

function renderExistingChannel(channel: AgentChannel) {
    const target = `#${channel.name}`;
    const post = `haus message send --target "${target}"`;
    return [
        `${target} already exists, so nothing was posted.`,
        `Members: ${handleList(channel.members)}`,
        ...(channel.archived ? ["It's archived; the next message there brings it back."] : []),
        channel.member
            ? `You're in it. Post with ${post}.`
            : `You're not in it. Add yourself with haus channel add "${target}" @<your handle>, then post with ${post}.`,
        '',
    ].join('\n');
}

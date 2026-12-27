import type { Chat } from '@haus/api';
import { toast } from '@heroui/react';
import { CopyLinkIcon, CursorTextIcon, UserCircleIcon } from '@hugeicons-pro/core-stroke-rounded';
import {
    appLink,
    serverChatRoute,
    settingsProjectRoute,
} from '../features/servers/server-routes.ts';
import { isChannelMember } from '../lib/channel-membership.ts';
import { writeClipboardText } from '../lib/clipboard.ts';
import { requestChatComposerFocus } from './chat-composer-focus.ts';
import type { AppCommand, AppCommandGroup, CommandContext } from './types.ts';

export function buildChatGroups(context: CommandContext) {
    const toCommand = (chat: Chat) => {
        const agent = chat.peerAgentId
            ? context.agents.find((candidate) => candidate.id === chat.peerAgentId)
            : null;
        const title =
            chat.kind === 'channel'
                ? (chat.name ?? 'channel')
                : (agent?.displayName ?? shortPeerLabel(chat));
        const typedAs = chat.kind === 'channel' ? `#${title}` : title;

        return {
            icon:
                chat.kind === 'channel'
                    ? { kind: 'channel' }
                    : {
                          agentId: chat.peerAgentId,
                          fallbackLabel: title,
                          kind: 'agent-avatar',
                      },
            id: `chat.${chat.id}`,
            keywords: ['chat', chatKindKeywords[chat.kind], typedAs, agent?.handle ?? ''],
            opensPage: true,
            run: () => context.navigate(serverChatRoute(context.serverSlug, chat.id)),
            title,
        } satisfies AppCommand;
    };

    return [
        {
            commands: context.chats.filter((chat) => chat.kind === 'channel').map(toCommand),
            id: 'channels',
            title: 'Channels',
        },
        {
            commands: context.projects.map(
                ({ color, icon, id, key, name }) =>
                    ({
                        icon: { color, icon, kind: 'project' },
                        id: `project.${id}`,
                        keywords: ['project', key, name],
                        opensPage: true,
                        run: () => context.navigate(settingsProjectRoute(context.serverSlug, id)),
                        title: name,
                    }) satisfies AppCommand
            ),
            id: 'projects',
            title: 'Projects',
        },
        {
            commands: context.chats
                .filter((chat) => chat.kind === 'captain' && !chat.peerAgentRetired)
                .map(toCommand),
            id: 'captain-chats',
            title: 'Captains',
        },
        {
            commands: context.chats
                .filter((chat) => chat.kind === 'dm' && !chat.peerAgentRetired)
                .map(toCommand),
            id: 'direct-messages',
            title: 'DMs',
        },
    ] satisfies AppCommandGroup[];
}

const chatKindKeywords: Record<Chat['kind'], string> = {
    captain: 'captain chat agent',
    channel: 'channel room',
    dm: 'direct message dm',
};

export function buildCurrentChatGroup(context: CommandContext, currentChat: Chat) {
    const agent = currentChat.peerAgentId
        ? context.agents.find((candidate) => candidate.id === currentChat.peerAgentId)
        : null;

    const hasComposer =
        currentChat.kind === 'channel'
            ? isChannelMember(currentChat, context.viewerUserId)
            : !currentChat.peerAgentRetired;

    return {
        commands: [
            ...(hasComposer
                ? [
                      {
                          icon: CursorTextIcon,
                          id: 'current-chat.focus-composer',
                          keywords: ['chat', 'composer', 'prompt', 'input', 'message'],
                          run: requestChatComposerFocus,
                          title: 'Focus Composer',
                      } satisfies AppCommand,
                  ]
                : []),
            {
                icon: CopyLinkIcon,
                id: 'current-chat.copy-link',
                keywords: ['chat', 'copy', 'link', 'url'],
                run: async () => {
                    await writeClipboardText(appLink(context.pathname));
                    toast.success('Chat link copied');
                },
                title: 'Copy Chat Link',
            },
            ...(agent
                ? [
                      {
                          icon: UserCircleIcon,
                          id: 'current-chat.open-agent-profile',
                          keywords: ['chat', 'captain', 'agent', 'profile', 'assistant'],
                          opensPage: true,
                          run: () => context.openAgentProfile(agent.id),
                          title: 'Captain Profile',
                      } satisfies AppCommand,
                  ]
                : []),
        ],
        id: 'current-chat',
        title: 'Current Chat',
    } satisfies AppCommandGroup;
}

function shortPeerLabel(chat: Chat) {
    const id = chat.peerAgentDisplayName ?? chat.peerUserId ?? 'DM';
    return id.length > 24 ? `${id.slice(0, 21)}…` : id;
}

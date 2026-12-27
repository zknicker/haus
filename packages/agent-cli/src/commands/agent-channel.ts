import { createHash } from 'node:crypto';
import { channelNameSchema } from '@haus/api';
import {
    renderChannelCreate,
    renderChannelList,
    renderChannelMembers,
} from '../agent-channel-render.ts';
import {
    agentChannelCreateSchema,
    agentChannelListSchema,
    agentChannelMembersSchema,
    agentChannelWriteSchema,
} from '../agent-directory-schemas.ts';
import { AgentCliError } from '../agent-error.ts';
import { handleList } from '../agent-person-render.ts';
import type { ParsedArgs } from '../parse.ts';
import type { SubCommand } from '../subcommand.ts';
import { valuesFor } from './agent-command-utils.ts';
import { defaultMessageDeps, type MessageDeps } from './agent-message-deps.ts';
import { fromFlagDescription, optionalFrom } from './agent-message-input.ts';

const createRecipe =
    "haus channel create retries --with @sentry,@zero <<'HAUSMSG'\nWhy do webhook retries fire twice?\nHAUSMSG";

export const CHANNEL_SUBCOMMANDS: SubCommand[] = [
    {
        examples: [createRecipe],
        flags: [
            {
                description: 'People and Captains to add; you are always in it',
                name: '--with',
                valueName: '<@handle,...>',
            },
            { description: fromFlagDescription, name: '--from', valueName: '<messageId>' },
        ],
        name: 'create',
        notes: [
            'The first message comes from stdin, and the channel starts with it.',
            'If the name is taken, nothing is posted: you get that channel, its members and how to post there.',
        ],
        positionals: ['<name>'],
        run: (args) => runChannelCreate(args, defaultMessageDeps()),
        summary: 'Start a channel with your first message',
        usage: 'haus channel create <name> [--with <@handle,...>] [--from <messageId>] < message',
    },
    {
        allowExtraPositionals: true,
        examples: ['haus channel add "#retries" @zero'],
        flags: [],
        name: 'add',
        notes: ['Adding posts nothing and wakes nobody. Name yourself to join.'],
        positionals: ['<#channel>', '<@handle>'],
        run: (args) => runChannelAdd(args, defaultMessageDeps()),
        summary: 'Add people or Captains to a channel',
        usage: 'haus channel add <#channel> <@handle> [<@handle> ...]',
    },
    {
        examples: ['haus channel leave "#retries"'],
        flags: [],
        name: 'leave',
        notes: ['Refused while you have active reminders, triggers or open claims there.'],
        positionals: ['<#channel>'],
        run: (args) => runChannelLeave(args, defaultMessageDeps()),
        summary: 'Stop getting what is posted in a channel',
        usage: 'haus channel leave <#channel>',
    },
    {
        examples: ['haus channel archive "#retries"'],
        flags: [],
        name: 'archive',
        notes: ['Members stay, and the next message there brings it back.'],
        positionals: ['<#channel>'],
        run: (args) => runChannelArchive(args, defaultMessageDeps()),
        summary: "Take a finished channel off everyone's list",
        usage: 'haus channel archive <#channel>',
    },
    {
        examples: ['haus channel list'],
        flags: [],
        name: 'list',
        positionals: [],
        run: () => runChannelList(defaultMessageDeps()),
        summary: 'List every channel with its members, archived ones marked',
        usage: 'haus channel list',
    },
    {
        examples: ['haus channel members "#retries"'],
        flags: [],
        name: 'members',
        positionals: ['<#channel>'],
        run: (args) => runChannelMembers(args, defaultMessageDeps()),
        summary: "List one channel's members with what each Captain owns",
        usage: 'haus channel members <#channel>',
    },
];

export async function runChannelCreate(args: ParsedArgs, deps: MessageDeps) {
    const name = channelName(args);
    const from = optionalFrom(args);
    const members = valuesFor(args, '--with').flatMap((value) => value.split(',').map(handleOf));
    const content = deps.stdinIsTty ? '' : await deps.readStdin();
    if (!content.trim()) {
        throw new AgentCliError(
            'MISSING_CONTENT',
            'A channel starts with your first message, on stdin.',
            { nextAction: createRecipe }
        );
    }
    const channel = { content, ...(from ? { from } : {}), members, name };
    const created = await deps.client.request('/api/agent/channels', agentChannelCreateSchema, {
        body: {
            ...(deps.compositionId ? { compositionId: deps.compositionId } : {}),
            ...channel,
            nonce: createHash('sha256').update(JSON.stringify(channel)).digest('hex'),
        },
        method: 'POST',
    });
    deps.write(renderChannelCreate(created));
    return 0;
}

export async function runChannelAdd(args: ParsedArgs, deps: MessageDeps) {
    const target = `#${channelName(args)}`;
    const members = args.positionals.slice(1).map(handleOf);
    if (members.length === 0) {
        throw new AgentCliError('INVALID_ARG', 'Name who to add.', {
            nextAction: `haus channel add "${target}" @zero`,
        });
    }
    const { channel } = await deps.client.request(
        '/api/agent/channels/add',
        agentChannelWriteSchema,
        { body: { members, target }, method: 'POST' }
    );
    deps.write(
        `Added ${handleList(members)} to #${channel.name}; nothing was posted. Members: ${handleList(channel.members)}\n`
    );
    return 0;
}

export async function runChannelLeave(args: ParsedArgs, deps: MessageDeps) {
    const { channel } = await writeChannel('/api/agent/channels/leave', args, deps);
    deps.write(
        `You left #${channel.name}. What's posted there no longer reaches you, and you can still read it.\n`
    );
    return 0;
}

export async function runChannelArchive(args: ParsedArgs, deps: MessageDeps) {
    const { channel } = await writeChannel('/api/agent/channels/archive', args, deps);
    deps.write(`Archived #${channel.name}. The next message there brings it back.\n`);
    return 0;
}

export async function runChannelList(deps: MessageDeps) {
    const { channels } = await deps.client.request('/api/agent/channels', agentChannelListSchema);
    deps.write(renderChannelList(channels));
    return 0;
}

export async function runChannelMembers(args: ParsedArgs, deps: MessageDeps) {
    const members = await deps.client.request(
        '/api/agent/channels/members',
        agentChannelMembersSchema,
        { query: { target: `#${channelName(args)}` } }
    );
    deps.write(renderChannelMembers(members));
    return 0;
}

async function writeChannel(path: string, args: ParsedArgs, deps: MessageDeps) {
    return await deps.client.request(path, agentChannelWriteSchema, {
        body: { target: `#${channelName(args)}` },
        method: 'POST',
    });
}

function channelName(args: ParsedArgs) {
    const name = channelNameSchema.safeParse(args.positionals[0]?.replace(/^#/u, ''));
    if (!name.success) {
        throw new AgentCliError(
            'INVALID_TARGET',
            'A channel name is 1 to 32 letters, numbers, dashes or underscores.',
            { nextAction: 'Quote the #, as in "#retries", so the shell does not drop it.' }
        );
    }
    return name.data;
}

function handleOf(value: string) {
    const handle = value.trim().replace(/^@/u, '');
    if (!handle) {
        throw new AgentCliError('INVALID_ARG', 'Name each member as @handle.');
    }
    return handle;
}

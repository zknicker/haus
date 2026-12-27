import { expect, test } from 'bun:test';
import type { AgentApiRequest, AgentApiRequester } from '../agent-api-client.ts';
import type { AgentCliMessage } from '../agent-api-schemas.ts';
import { AgentCliError } from '../agent-error.ts';
import { parseSubcommandArgs } from '../subcommand.ts';
import {
    CHANNEL_SUBCOMMANDS,
    runChannelAdd,
    runChannelArchive,
    runChannelCreate,
    runChannelLeave,
    runChannelList,
    runChannelMembers,
} from './agent-channel.ts';

const retries = {
    archived: false,
    member: true,
    members: ['forge', 'sentry', 'zach'],
    name: 'retries',
};

const posted = {
    attachments: [],
    author: { id: 'agt_forge', kind: 'agent', label: 'Forge', metadata: {} },
    body_kind: 'text',
    chat_id: 'cht_retries',
    content: 'Why do retries fire twice?',
    created_at: '2026-12-26T12:00:00.000Z',
    deleted_at: null,
    delivery_id: null,
    id: 'msg_1a2b3c4d5e6f',
    metadata: {},
    nonce: 'nonce',
    role: 'assistant',
    sender: { description: null, handle: 'forge', type: 'agent' },
    sequence: 1,
} satisfies AgentCliMessage;

function argsOf(name: string, ...raw: string[]) {
    const command = CHANNEL_SUBCOMMANDS.find((entry) => entry.name === name);
    if (!command) {
        throw new Error(`haus channel ${name} is not a command.`);
    }
    return parseSubcommandArgs('channel', command, raw);
}

function channelDeps(response: unknown, stdin = '') {
    const output: string[] = [];
    const seen: Array<AgentApiRequest & { route: string }> = [];
    const client: AgentApiRequester = {
        request: (route, schema, input) => {
            seen.push({ ...input, route });
            return response instanceof Error
                ? Promise.reject(response)
                : Promise.resolve(schema.parse(response));
        },
    };
    return {
        client,
        mintNonce: () => 'nonce',
        output,
        readStdin: () => Promise.resolve(stdin),
        seen,
        stdinIsTty: false,
        write: (text: string) => {
            output.push(text);
        },
    };
}

test('create posts the first message with the members and the message it is for', async () => {
    const deps = channelDeps(
        { channel: retries, message: posted, state: 'sent' },
        'Why do retries fire twice?\n'
    );
    await runChannelCreate(
        argsOf('create', 'retries', '--with', '@sentry, @zach', '--from', '9f8e7d6c'),
        deps
    );

    expect(deps.seen).toEqual([
        {
            body: {
                content: 'Why do retries fire twice?\n',
                from: '9f8e7d6c',
                members: ['sentry', 'zach'],
                name: 'retries',
                nonce: expect.any(String),
            },
            method: 'POST',
            route: '/api/agent/channels',
        },
    ]);
    expect(deps.output.join('')).toBe(
        [
            'Started #retries. Members: @forge, @sentry, @zach.',
            'Message sent to #retries. Message ID: msg_1a2b3c4d5e6f',
            'Posted at the top of #retries; members see it in the channel.',
            '',
        ].join('\n')
    );
});

test('the same create run again keeps its nonce, and a different one gets its own', async () => {
    const nonceOf = async (content: string, ...args: string[]) => {
        const deps = channelDeps({ channel: retries, message: posted, state: 'sent' }, content);
        await runChannelCreate(argsOf('create', 'retries', ...args), deps);
        const [sent] = deps.seen as { body: { nonce: string } }[];
        return sent?.body.nonce;
    };
    const first = await nonceOf('Why twice?', '--with', '@sentry');
    expect(await nonceOf('Why twice?', '--with', '@sentry')).toBe(first);
    expect(await nonceOf('Why three times?', '--with', '@sentry')).not.toBe(first);
    expect(await nonceOf('Why twice?', '--with', '@zach')).not.toBe(first);
});

test('create on a taken name says nothing was posted and how to post there', async () => {
    const joined = channelDeps({ channel: retries, state: 'exists' }, 'Hello');
    await runChannelCreate(argsOf('create', 'Retries'), joined);
    expect(joined.output.join('')).toBe(
        [
            '#retries already exists, so nothing was posted.',
            'Members: @forge, @sentry, @zach',
            'You\'re in it. Post with haus message send --target "#retries".',
            '',
        ].join('\n')
    );

    const outside = channelDeps(
        {
            channel: { ...retries, archived: true, member: false, members: ['zach'] },
            state: 'exists',
        },
        'Hello'
    );
    await runChannelCreate(argsOf('create', 'retries'), outside);
    expect(outside.output.join('')).toBe(
        [
            '#retries already exists, so nothing was posted.',
            'Members: @zach',
            "It's archived; the next message there brings it back.",
            'You\'re not in it. Add yourself with haus channel add "#retries" @<your handle>, then post with haus message send --target "#retries".',
            '',
        ].join('\n')
    );
});

test('create without a first message is refused before any request', async () => {
    const deps = channelDeps({}, '  \n');
    await expect(runChannelCreate(argsOf('create', 'retries'), deps)).rejects.toMatchObject({
        code: 'MISSING_CONTENT',
    });
    expect(deps.seen).toEqual([]);
});

test('add sends every handle named and prints who is in the channel now', async () => {
    const deps = channelDeps({ channel: retries });
    await runChannelAdd(argsOf('add', '#retries', '@sentry', 'zach'), deps);

    expect(deps.seen).toEqual([
        {
            body: { members: ['sentry', 'zach'], target: '#retries' },
            method: 'POST',
            route: '/api/agent/channels/add',
        },
    ]);
    expect(deps.output.join('')).toBe(
        'Added @sentry, @zach to #retries; nothing was posted. Members: @forge, @sentry, @zach\n'
    );
    await expect(runChannelAdd(argsOf('add', '#retries'), deps)).rejects.toMatchObject({
        code: 'INVALID_ARG',
    });
});

test('leave and archive name the channel and what happens next', async () => {
    const left = channelDeps({ channel: { ...retries, member: false } });
    await runChannelLeave(argsOf('leave', '#retries'), left);
    expect(left.seen[0]).toMatchObject({
        body: { target: '#retries' },
        route: '/api/agent/channels/leave',
    });
    expect(left.output.join('')).toBe(
        "You left #retries. What's posted there no longer reaches you, and you can still read it.\n"
    );

    const archived = channelDeps({ channel: { ...retries, archived: true } });
    await runChannelArchive(argsOf('archive', '#retries'), archived);
    expect(archived.seen[0]).toMatchObject({ route: '/api/agent/channels/archive' });
    expect(archived.output.join('')).toBe(
        'Archived #retries. The next message there brings it back.\n'
    );
});

test('a refusal keeps the words of the Server', async () => {
    const refusal = new AgentCliError(
        'CHANNEL_MEMBER_HAS_WORK',
        'You still have work in #retries: reminder "Check the deploy".'
    );
    await expect(runChannelLeave(argsOf('leave', '#retries'), channelDeps(refusal))).rejects.toBe(
        refusal
    );
});

test('list shows every channel with its members, marking yours and archived ones', async () => {
    const deps = channelDeps({
        channels: [
            retries,
            { archived: true, member: false, members: ['zach'], name: 'launch' },
            { archived: true, member: true, members: [], name: 'old' },
        ],
    });
    await runChannelList(deps);
    expect(deps.output.join('')).toBe(
        [
            '## Channels (3)',
            "#retries [you're in it] Members: @forge, @sentry, @zach",
            '#launch [archived] Members: @zach',
            "#old [you're in it, archived] Members: none",
            '',
        ].join('\n')
    );
});

test('members shows what each Captain owns and each person’s timezone', async () => {
    const deps = channelDeps({
        members: [
            { description: 'Runs the ads', handle: 'beacon', role: 'agent' },
            { description: 'Owner', handle: 'zach', role: 'human', timezone: 'Europe/Berlin' },
        ],
        target: '#product',
    });
    await runChannelMembers(argsOf('members', '#product'), deps);

    expect(deps.seen[0]).toMatchObject({ query: { target: '#product' } });
    expect(deps.output.join('')).toBe(
        [
            '## Channel Members for #product (2 members)',
            '@beacon [agent] — Runs the ads',
            '@zach [human] [timezone: Europe/Berlin] — Owner',
            '',
        ].join('\n')
    );
});

test('a name the Server would refuse is caught before any request', async () => {
    const deps = channelDeps({});
    await expect(runChannelArchive(argsOf('archive', '#two words'), deps)).rejects.toMatchObject({
        code: 'INVALID_TARGET',
    });
    expect(deps.seen).toEqual([]);
});

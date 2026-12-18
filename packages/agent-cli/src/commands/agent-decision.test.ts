import { expect, test } from 'bun:test';
import type * as z from 'zod';
import type { AgentApiRequest, AgentApiRequester } from '../agent-api-client.ts';
import { commandGroups } from '../agent-cli.ts';
import type { ParsedArgs } from '../parse.ts';
import { runDecisionAsk, runDecisionWithdraw } from './agent-decision.ts';

const decision = {
    addresseeUserId: 'usr_ada',
    askerAgentId: 'agt_orbit',
    chatId: 'cht_shop',
    createdAt: '2026-12-02T12:00:00.000Z',
    dueAt: null,
    evidence: 'Friday ships without the reshot photos.',
    id: 'dcs_1234567890abcdef',
    messageId: 'msg_1a2b3c4d5e6f7890',
    options: ['Friday', 'Monday'],
    question: 'Launch Friday or Monday?',
    recommendedIndex: 1,
    status: 'open',
};

interface Seen {
    input?: AgentApiRequest;
    route?: string;
}

function server(seen: Seen, response: unknown) {
    return {
        request: <T>(route: string, schema: z.ZodType<T>, input?: AgentApiRequest) => {
            seen.route = route;
            seen.input = input;
            return Promise.resolve(schema.parse(response));
        },
    } satisfies AgentApiRequester;
}

const unreachable: AgentApiRequester = {
    request() {
        throw new Error('The Decision must not reach the Server.');
    },
};

function deps(client: AgentApiRequester, output: string[] = [], stdin = decision.evidence) {
    return {
        client,
        mintNonce: () => 'cli-nonce',
        readStdin: () => Promise.resolve(`${stdin}\n`),
        stdinIsTty: false,
        write: (text: string) => output.push(text),
    };
}

function askArgs(
    values: Record<string, string> = {},
    options: string[] = ['Friday', 'Monday'],
    attachmentIds: string[] = []
) {
    return {
        flags: {},
        help: false,
        positionals: [],
        valueLists: { '--attachment-id': attachmentIds, '--option': options },
        values: {
            '--question': 'Launch Friday or Monday?',
            '--recommend': '2',
            '--target': '#shop',
            '--to': '@Ada',
            ...values,
        },
    } satisfies ParsedArgs;
}

test('decision is a CLI family with ask and withdraw', () => {
    expect(commandGroups.decision.map((sub) => sub.name)).toEqual(['ask', 'withdraw']);
});

test('ask posts one Decision with the stdin evidence and says who sees it', async () => {
    const seen: Seen = {};
    const output: string[] = [];
    const receipt = {
        addresseeHandle: 'ada',
        chatId: 'cht_shop',
        decision,
        idempotent: false,
        messageId: decision.messageId,
        sequence: 7,
        target: '#shop',
    };

    const exitCode = await runDecisionAsk(
        askArgs({ '--due': '2026-12-04T17:00:00Z', '--reply-to': '9f8e7d6c' }, undefined, [
            'att_1',
        ]),
        deps(server(seen, receipt), output)
    );

    expect(exitCode).toBe(0);
    expect(seen.route).toBe('/api/agent/decisions');
    expect(seen.input).toEqual({
        body: {
            addresseeHandle: 'ada',
            attachmentIds: ['att_1'],
            dueAt: '2026-12-04T17:00:00Z',
            evidence: 'Friday ships without the reshot photos.',
            nonce: 'cli-nonce',
            options: ['Friday', 'Monday'],
            question: 'Launch Friday or Monday?',
            recommendedIndex: 1,
            replyToMessageId: '9f8e7d6c',
            target: '#shop',
        },
        method: 'POST',
    });
    expect(output.join('')).toBe(
        'Decision sent to #shop for @ada. Message ID: msg_1a2b3c4d5e6f7890\n' +
            'Decision ID: dcs_1234567890abcdef\n' +
            '@ada is notified, and it stays in their Inbox until they answer. Their answer arrives as an inline reply to this message.\n'
    );
});

test('withdraw takes back an open Decision and says what changed', async () => {
    const seen: Seen = {};
    const output: string[] = [];
    const receipt = {
        decision: { ...decision, closedAt: '2026-12-02T13:00:00.000Z', status: 'withdrawn' },
        target: '#shop',
    };

    await runDecisionWithdraw(
        { flags: {}, help: false, positionals: ['1a2b3c4d'], values: {} },
        deps(server(seen, receipt), output)
    );

    expect(seen.route).toBe('/api/agent/decisions/withdraw');
    expect(seen.input).toEqual({ body: { messageId: '1a2b3c4d' }, method: 'POST' });
    expect(output.join('')).toBe(
        "Decision withdrawn in #shop. It left the person's Inbox, and its card now shows it withdrawn; nothing was posted.\n"
    );
});

test('a malformed Decision fails before any request, with a next action', async () => {
    const local = deps(unreachable);
    const refusal = async (args: ParsedArgs, stdin?: string) => {
        const error = await runDecisionAsk(
            args,
            stdin === undefined ? local : deps(unreachable, [], stdin)
        ).catch((caught: unknown) => caught);
        expect(error).toBeInstanceOf(Error);
        return (error as Error).message;
    };

    expect(await refusal(askArgs({ '--target': 'shop' }))).toBe('Invalid target "shop".');
    expect(await refusal(askArgs({ '--to': '@not a handle' }))).toBe(
        'Invalid handle "@not a handle".'
    );
    expect(await refusal(askArgs({ '--to': '@everyone' }))).toBe('Invalid handle "@everyone".');
    expect(await refusal(askArgs({ '--question': 'q'.repeat(81) }))).toBe(
        '--question is one line of at most 80 characters; this one is 81.'
    );
    expect(await refusal(askArgs({}, ['Friday']))).toBe(
        'A Decision takes 2 to 4 --option values; got 1.'
    );
    expect(await refusal(askArgs({}, ['A', 'B', 'C', 'D', 'E']))).toBe(
        'A Decision takes 2 to 4 --option values; got 5.'
    );
    expect(await refusal(askArgs({}, ['Friday', 'o'.repeat(41)]))).toContain(
        'Each --option is one line of 1 to 40 characters'
    );
    expect(await refusal(askArgs({}, ['Friday', 'Friday']))).toBe(
        'Each --option must be distinct.'
    );
    expect(await refusal(askArgs({ '--recommend': '3' }))).toBe(
        '--recommend is the number of an option, 1 to 2; got "3".'
    );
    expect(await refusal(askArgs({ '--recommend': '0' }))).toContain('--recommend is the number');
    expect(await refusal(askArgs({}, undefined, ['a1', 'a2', 'a3', 'a4', 'a5']))).toContain(
        'at most 4 distinct images'
    );
    expect(await refusal(askArgs({ '--due': 'Friday' }))).toBe(
        '--due "Friday" is not an ISO time.'
    );
    expect(await refusal(askArgs(), '   ')).toBe(
        'The evidence on stdin is 1 to 280 characters; this is 0.'
    );
    expect(await refusal(askArgs(), 'e'.repeat(281))).toBe(
        'The evidence on stdin is 1 to 280 characters; this is 281.'
    );
});

test('withdraw needs the Decision message ID', async () => {
    await expect(
        runDecisionWithdraw(
            { flags: {}, help: false, positionals: [' '], values: {} },
            deps(unreachable)
        )
    ).rejects.toThrow('The Decision message ID is required.');
});

test('ask sends the Issue and review time with the question and prints both identifiers', async () => {
    const seen: Seen = {};
    const output: string[] = [];
    const nextCheckAt = new Date(Date.now() + 7200000).toISOString();
    const receipt = {
        addresseeHandle: 'ada',
        decision,
        idempotent: false,
        messageId: decision.messageId,
        target: '#shop',
    };
    await runDecisionAsk(
        askArgs({ '--issue': 'shop-60', '--until': nextCheckAt }),
        deps(server(seen, receipt), output)
    );
    expect(seen.input?.body).toMatchObject({ issueCode: 'SHOP-60', nextCheckAt });
    expect(output.join('')).toContain(decision.id);
    expect(output.join('')).toContain(decision.messageId);
    expect(output.join('')).toContain('SHOP-60 is waiting');
    await expect(
        runDecisionAsk(askArgs({ '--until': nextCheckAt }), deps(unreachable))
    ).rejects.toThrow('--issue');
});

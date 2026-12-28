import { afterEach, describe, expect, jest, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { apiKeyConnection } from '../codex/codex-connections.fixture.ts';
import {
    captainPolicy,
    codexRig,
    inTurn,
    responds,
    says,
    toolCall,
} from '../codex/codex-stand-in.ts';
import type { ToolOutcome } from '../run-context.ts';
import { drainCleanups, live, startedRun } from '../runner-test-server.ts';
import { createSubagentRunner } from './run-subagent.ts';
import { isSubagentHausCommandAllowed, subagentTools } from './subagent-tools.ts';

afterEach(() => {
    jest.useRealTimers();
    return drainCleanups();
});

describe('ephemeral subagents', () => {
    test('allows read-only haus commands and blocks chat-sending or mutating haus commands', () => {
        for (const argv of [
            ['drive', 'view', 'projects/JOYH/AGENTS.md'],
            ['message', 'read', '--target', '#all'],
            ['issue', 'show', 'JOYH-4'],
            ['computer', 'list'],
            ['channel', 'list'],
            ['channel', 'members', '#retries'],
            ['manual', 'get', 'computers'],
            ['task', 'show', 'k3mq7xta'],
            ['inbox'],
            ['message', 'send', '--help'],
        ]) {
            expect(isSubagentHausCommandAllowed(argv)).toBe(true);
        }
        for (const argv of [
            ['message', 'send', '--target', '#all'],
            ['message', 'react', '--message-id', 'msg_1', '--emoji', '👍'],
            ['task', 'start', '--title', 'Sub'],
            ['task', 'send', 'k3mq7xta'],
            ['task', 'archive', 'k3mq7xta'],
            ['drive', 'write', 'notes/a.md', '--from', '/tmp/a.md'],
            ['decision', 'ask'],
            ['channel', 'create', 'retries'],
            ['channel', 'leave', '#retries'],
            ['issue', 'create'],
        ]) {
            expect(isSubagentHausCommandAllowed(argv)).toBe(false);
        }
    });

    test('runs an ephemeral turn, returns its final text, enforces read-only haus, and cleans up its temp dir', async () => {
        const ran: (readonly string[])[] = [];
        const { dir, subagent } = await subagentOn({
            answer: inTurn(
                () =>
                    responds([
                        toolCall('c_send', 'shell', {
                            command: ['bash', '-lc', "haus message send --target '#all' <<< 'hi'"],
                        }),
                        toolCall('c_nest', 'subagent', {
                            description: 'nested',
                            prompt: 'recurse',
                        }),
                        toolCall('c_ok', 'shell', { command: ['echo', 'check-stock'] }),
                    ]),
                () => says('msg_1', 'Navy 2XL is in stock at Printful.')
            ),
            tools: {
                shell: (_id, input) => {
                    ran.push(input.command);
                    return Promise.resolve({
                        content: [{ text: '2XL Navy: in stock', type: 'text' }],
                        isError: false,
                    } satisfies ToolOutcome);
                },
            },
        });

        const outcome = await subagent(
            'toolu_sub_1',
            { description: 'Check Printful stock', prompt: 'Check whether 2XL Navy is in stock.' },
            live()
        );

        expect(outcome).toEqual({
            content: [{ text: 'Navy 2XL is in stock at Printful.', type: 'text' }],
            isError: false,
        });
        expect(ran).toEqual([['echo', 'check-stock']]);
        expect(existsSync(join(dir, 'subagents', 'run_1-toolu_sub_1'))).toBe(false);
    });

    test('a subagent that works for an hour returns its whole answer', async () => {
        const asked = Promise.withResolvers<void>();
        const answer = Promise.withResolvers<void>();
        const long = 'Found it. '.repeat(5000);
        const { subagent } = await subagentOn({
            answer: async () => {
                asked.resolve();
                await answer.promise;
                return says('msg_1', long);
            },
        });
        jest.useFakeTimers();

        const outcome = subagent(
            'toolu_sub_2',
            { description: 'Audit', prompt: 'Audit it.' },
            live()
        );
        await asked.promise;
        jest.advanceTimersByTime(60 * 60_000);
        answer.resolve();

        expect(await outcome).toEqual({
            content: [{ text: long.trim(), type: 'text' }],
            isError: false,
        });
    });

    test('a subagent whose sign-in is refused reports the failure instead of an empty answer', async () => {
        const { subagent } = await subagentOn({
            answer: () =>
                Response.json({ error: { message: 'Incorrect API key.' } }, { status: 401 }),
            connection: apiKeyConnection('sk-proj-test-0123456789abcdef'),
        });

        const outcome = await subagent(
            'toolu_sub_3',
            { description: 'Audit', prompt: 'Audit it.' },
            live()
        );

        expect(outcome.isError).toBe(true);
        expect(outcome.content[0]).not.toMatchObject({
            text: expect.stringContaining('no text output'),
        });
    });

    test('subagentTools blocks recursive subagent calls and mutating haus commands in shell', async () => {
        const { run } = await startedRun();
        const scoped = subagentTools(run.tools);

        const nested = await scoped.subagent(
            'call_1',
            { description: 'nested', prompt: 'recurse' },
            live()
        );
        expect(nested.isError).toBe(true);
        expect(nested.content[0]).toMatchObject({
            text: expect.stringContaining('cannot start another subagent'),
        });

        const send = await scoped.shell(
            'call_2',
            { command: ['bash', '-lc', "haus message send --target '#all' <<< 'hi'"] },
            live()
        );
        expect(send.isError).toBe(true);
        expect(send.content[0]).toMatchObject({
            text: expect.stringContaining('read-only `haus` commands'),
        });
    });
});

async function subagentOn(input: Parameters<typeof codexRig>[0]) {
    const rig = await codexRig(input);
    await rig.open(undefined, { policy: captainPolicy });
    const agentDir = join(rig.dir, 'agt_1');
    const subagent = createSubagentRunner({
        agentDir,
        connection: rig.connection,
        factory: rig.harness.factory,
        harness: 'codex-app-server',
        kind: 'captain',
        reasoningEffort: 'default',
        start: {
            agentId: 'agt_1',
            modelId: 'gpt-6.2-sol',
            runId: 'run_1',
            runtimeId: 'codex',
            sessionGeneration: 1,
        },
        tools: rig.tools,
    });
    return { dir: agentDir, subagent };
}

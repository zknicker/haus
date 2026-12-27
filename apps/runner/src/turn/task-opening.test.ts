import { afterEach, describe, expect, test } from 'bun:test';
import type { AgentStartCommand, RunnerSessionPolicy } from '@haus/api';
import { drainCleanups, live, startedRun } from '../runner-test-server.ts';
import { composeTaskOpening, extractBriefDrivePaths } from './task-opening.ts';
import { turnFailureFields } from './turn-failure.ts';

afterEach(drainCleanups);

const taskPolicy: RunnerSessionPolicy = {
    idleCompaction: false,
    kind: 'task',
    memoryPath: null,
    rulePaths: [],
    task: {
        captainHandle: 'piper',
        driveFolders: ['agents/piper/reports/k3mq7xta'],
        issues: [],
        repo: null,
        shortId: 'k3mq7xta',
        startedByPerson: false,
        title: 'Add 2XL hoodies',
    },
    warmIdleMs: 60_000,
};

describe('task opening Drive preloading', () => {
    test('extracts up to 5 unique sanitized drive:// paths from brief messages', () => {
        const inbox: AgentStartCommand['inbox'] = [
            {
                chatId: 'chat_1',
                content:
                    'See [runbook](drive://projects/JOYH/runbook.md) and drive://projects/JOYH/pricing.md. Ignore drive://../escape.md and duplicate drive://projects/JOYH/runbook.md.',
                createdAt: '2026-12-05T10:00:00.000Z',
                id: 'msg_1',
                senderHandle: 'piper',
                senderType: 'agent',
                sequence: 1,
                target: 'task:k3mq7xta',
            },
        ];

        expect(extractBriefDrivePaths(inbox)).toEqual([
            'projects/JOYH/runbook.md',
            'projects/JOYH/pricing.md',
        ]);
    });

    test('preloads cited Drive files into the Task opening input and skips missing ones', async () => {
        const { run, server } = await startedRun({
            '/api/agent/artifacts/art_1/download': () =>
                Response.json({ download_url: `${server.url}/drive-raw/runbook.md` }),
            '/api/agent/artifacts/by-path': (_body, url) => {
                const path = url.searchParams.get('path');
                if (path === 'projects/JOYH/runbook.md') {
                    return Response.json({
                        artifact: { artifact_id: 'art_1', path },
                    });
                }
                return new Response('Not found', { status: 404 });
            },
            '/api/agent/tasks/replay': () => Response.json({ messages: [], omitted: 0, total: 0 }),
            '/drive-raw/runbook.md': () =>
                new Response('# Runbook\nAlways check Printful stock first.\n'),
        });

        const opening = await composeTaskOpening({
            authority: run.authority,
            log: () => undefined,
            policy: taskPolicy,
            signal: live(),
            start: {
                ...run.start,
                inbox: [
                    {
                        chatId: 'chat_1',
                        content:
                            'Follow [runbook](drive://projects/JOYH/runbook.md) and [missing](drive://projects/JOYH/missing.md).',
                        createdAt: '2026-12-05T10:00:00.000Z',
                        id: 'msg_1',
                        senderHandle: 'piper',
                        senderType: 'agent',
                        sequence: 1,
                        target: 'task:k3mq7xta',
                    },
                ],
            },
            tools: run.tools,
        });

        expect(opening).toBe(
            '## Attached Drive files\n\n### projects/JOYH/runbook.md\n\n# Runbook\nAlways check Printful stock first.'
        );
    });
});

test('a starting repo that does not open stops the opening with the reason', async () => {
    const { run, server } = await startedRun({
        '/api/agent/tasks/replay': () => Response.json({ messages: [], omitted: 0, total: 0 }),
    });
    const task = taskPolicy.task;
    const opening = composeTaskOpening({
        authority: run.authority,
        log: () => undefined,
        policy: { ...taskPolicy, task: task && { ...task, repo: { name: 'acme/app', ref: null } } },
        signal: live(),
        start: run.start,
        tools: run.tools,
    }).catch((error: unknown) => error);
    await server.frame('invocation-request');
    const reason = 'Could not clone acme/app: the Haus GitHub App needs access to acme/app.';
    server.answer({
        outcome: 'failed',
        output: { kind: 'text', text: reason },
        runId: run.start.runId,
        seq: 0,
        toolCallId: 'task-checkout',
    });

    expect(turnFailureFields(await opening)).toMatchObject({
        failureCode: 'checkout-failed',
        failureKind: 'checkout',
        failureReason: reason,
    });
});

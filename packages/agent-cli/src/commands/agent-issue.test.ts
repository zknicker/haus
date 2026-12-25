import { describe, expect, test } from 'bun:test';
import type { AgentIssueRow } from '@haus/api';
import * as z from 'zod';
import type { ParsedArgs } from '../parse.ts';
import {
    runIssueComment,
    runIssueCreate,
    runIssueList,
    runIssueShow,
    runIssueSubscription,
    runIssueUpdate,
    runIssueWait,
} from './agent-issue-actions.ts';
import type { IssueDeps } from './agent-issue-view.ts';
import { args, harness } from './agent-task.fixture.ts';

const issue: AgentIssueRow = {
    assignee: { handle: 'orbit', kind: 'captain' },
    closedSubIssueCount: 1,
    code: 'GEN-12',
    createdAt: '2026-11-26T09:00:00.000Z',
    creator: { handle: 'ada', kind: 'user' },
    dueOn: null,
    labels: ['Security'],
    parent: null,
    priority: 'high',
    state: 'todo',
    subIssueCount: 2,
    taskIds: [],
    title: 'Rotate the signing key',
    updatedAt: '2026-11-26T10:00:00.000Z',
    version: 3,
};

function issueHarness(respond: Parameters<typeof harness>[0]) {
    const stub = harness(respond);
    return {
        ...stub,
        exec: (
            action: (parsed: ParsedArgs, deps: IssueDeps) => Promise<number>,
            parsed: ParsedArgs
        ) => stub.run((input, deps) => action(input, { ...deps, stdinIsTty: false }), parsed),
    };
}

describe('haus issue', () => {
    test('create files the stdin description in the caller Project', async () => {
        const stub = issueHarness(() => ({ issue }));
        await stub.exec(
            runIssueCreate,
            args({
                values: {
                    '--assignee': 'kit',
                    '--priority': 'high',
                    '--title': 'Rotate the signing key',
                },
            })
        );
        expect(stub.calls).toEqual([
            {
                input: {
                    body: {
                        assignee: '@kit',
                        description: 'From stdin',
                        priority: 'high',
                        title: 'Rotate the signing key',
                    },
                    method: 'POST',
                },
                route: '/api/agent/issues/create',
            },
        ]);
        expect(stub.lines.join('')).toBe(
            'Created GEN-12 [todo] "Rotate the signing key" · priority high · assigned @orbit · labels Security · 1/2 sub-issues closed\n'
        );
    });

    test('create --project files on another board for the named Captain, with the message that asked', async () => {
        const stub = issueHarness(() => ({ issue: { ...issue, code: 'TECH-4' } }));
        await stub.exec(
            runIssueCreate,
            args({
                values: {
                    '--assignee': '@forge',
                    '--from': '1a2b3c4d',
                    '--project': 'TECH',
                    '--target': '#product',
                    '--title': 'Fix pagination',
                },
            })
        );
        expect(stub.calls[0]?.input?.body).toEqual({
            assignee: '@forge',
            description: 'From stdin',
            from: '1a2b3c4d',
            project: 'TECH',
            target: '#product',
            title: 'Fix pagination',
        });
    });

    test('subscribe and unsubscribe set the subscription and say what changed', async () => {
        const stub = issueHarness((_route, input) => ({
            code: 'TECH-4',
            subscribed: z.object({ subscribed: z.boolean() }).parse(input?.body).subscribed,
        }));
        await stub.exec(
            (parsed, deps) => runIssueSubscription(parsed, deps, true),
            args({ positionals: ['TECH-4'] })
        );
        await stub.exec(
            (parsed, deps) => runIssueSubscription(parsed, deps, false),
            args({ positionals: ['TECH-4'] })
        );
        expect(stub.calls).toEqual([
            {
                input: { body: { code: 'TECH-4', subscribed: true }, method: 'POST' },
                route: '/api/agent/issues/subscription',
            },
            {
                input: { body: { code: 'TECH-4', subscribed: false }, method: 'POST' },
                route: '/api/agent/issues/subscription',
            },
        ]);
        expect(stub.lines.join('')).toBe(
            'Subscribed to TECH-4: comments and state changes by others reach you.\nUnsubscribed from TECH-4.\n'
        );
    });

    test('update claims with --expect-assignee none, sent as null', async () => {
        const stub = issueHarness(() => ({ issue }));
        await stub.exec(
            runIssueUpdate,
            args({
                positionals: ['GEN-12'],
                values: { '--assignee': 'me', '--expect-assignee': 'none', '--due': 'none' },
            })
        );
        expect(stub.calls[0]?.input?.body).toEqual({
            assignee: 'me',
            code: 'GEN-12',
            dueOn: null,
            expectAssignee: null,
            expectedVersion: undefined,
        });
    });

    test('wait records a future review and optional dependency through the Agent API', async () => {
        const stub = issueHarness(() => ({ issue }));
        await stub.exec(
            runIssueWait,
            args({
                positionals: ['GEN-12'],
                values: {
                    '--dependency': 'TECH-52',
                    '--reason': 'Waiting for the connector to settle.',
                    '--until': '2026-12-20T14:00:00Z',
                },
            })
        );
        expect(stub.calls).toEqual([
            {
                input: {
                    body: {
                        code: 'GEN-12',
                        dependency: 'TECH-52',
                        nextCheckAt: '2026-12-20T14:00:00Z',
                        reason: 'Waiting for the connector to settle.',
                    },
                    method: 'POST',
                },
                route: '/api/agent/issues/wait',
            },
        ]);
        expect(stub.lines.join('')).toBe(
            'Waiting on GEN-12 until 2026-12-20T14:00:00Z: Waiting for the connector to settle.\n'
        );
    });

    test('list defaults to open Issues assigned to the caller', async () => {
        const stub = issueHarness(() => ({ issues: [issue], omitted: 2 }));
        await stub.exec(runIssueList, args());
        expect(stub.calls[0]?.input).toEqual({
            method: 'GET',
            query: {
                assignee: 'me',
                parent: undefined,
                project: undefined,
                query: undefined,
                state: undefined,
            },
        });
        expect(stub.lines.join('')).toContain('3 Issues assigned to you, by priority then age:');
        expect(stub.lines.join('')).toContain('Truncated: 2 more.');
    });

    test('show prints comments and activity', async () => {
        const stub = issueHarness(() => ({
            activity: [
                {
                    actor: { handle: 'ada', kind: 'user' },
                    createdAt: '2026-11-26T09:30:00.000Z',
                    from: 'todo',
                    kind: 'state_changed',
                    to: 'in_progress',
                },
            ],
            comments: [
                {
                    author: { handle: 'orbit', kind: 'captain' },
                    body: 'On it.',
                    createdAt: '2026-11-26T09:40:00.000Z',
                    id: 'icm_1',
                    parentCommentId: null,
                    replyToCommentId: null,
                },
            ],
            description: 'Rotate it before Friday.',
            issue,
            pullRequests: [],
            subIssues: [],
        }));
        await stub.exec(runIssueShow, args({ positionals: ['GEN-12'] }));
        const text = stub.lines.join('');
        expect(text).toContain('Description:\nRotate it before Friday.');
        expect(text).toContain('@orbit: On it.');
        expect(text).toContain('@ada state changed: todo → in_progress');
    });

    test('show prints whole comment bodies, line breaks and all', async () => {
        const body = `${'The deploy key rotates weekly. '.repeat(6)}\n\nSteps:\n1. Revoke the old key.`;
        const stub = issueHarness(() => ({
            activity: [],
            comments: [
                {
                    author: { handle: 'orbit', kind: 'captain' },
                    body,
                    createdAt: '2026-11-26T09:40:00.000Z',
                    id: 'icm_1',
                    parentCommentId: null,
                    replyToCommentId: null,
                },
            ],
            description: '',
            issue,
            pullRequests: [],
            subIssues: [],
        }));
        await stub.exec(runIssueShow, args({ positionals: ['GEN-12'] }));
        const text = stub.lines.join('');
        expect(text).toContain('The deploy key rotates weekly. '.repeat(6).trim());
        expect(text).toContain('Steps:');
        expect(text).toContain('1. Revoke the old key.');
        expect(text).not.toContain('…');
    });

    test('a comment receipt reports only the Captain mentions the Server queued', async () => {
        for (const [queuedCaptainMentions, expected] of [
            [[], 'No Captain notifications queued by mention.'],
            [['orbit'], 'Queued for @orbit by mention.'],
            [undefined, 'The Server did not report whether any Captain mentions were queued.'],
        ] as const) {
            const stub = issueHarness(() => ({
                comment: {
                    author: { handle: 'kit', kind: 'captain', extra: true },
                    extra: true,
                    body: '@orbit @unknown see this',
                    createdAt: '2026-11-26T09:40:00.000Z',
                    id: 'icm_1',
                    parentCommentId: null,
                    replyToCommentId: null,
                },
                extra: true,
                ...(queuedCaptainMentions ? { queuedCaptainMentions } : {}),
            }));
            await stub.exec(runIssueComment, args({ positionals: ['GEN-12'] }));
            expect(stub.calls[0]?.input?.query).toEqual({ receipt: 'mentions' });
            expect(stub.lines.join('').split('\n')[0]).toBe('Commented on GEN-12. ' + expected);
        }
    });

    test('a comment needs a body and an Issue code', async () => {
        const stub = issueHarness(() => ({}));
        await expect(stub.exec(runIssueComment, args({ positionals: ['gen-12'] }))).rejects.toThrow(
            'GEN-12'
        );
    });
});

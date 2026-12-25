import { describe, expect, test } from 'bun:test';
import type { RunnerModelConnection, RunnerSessionPolicy } from '@haus/api';
import { claudeLaunchFacts, claudeLaunchKey, claudeQueryOptions } from './claude-launch.ts';

const plan: RunnerModelConnection = {
    credential: { kind: 'setup-token', token: 'sk-ant-oat01-first' },
    credentialVersion: 1,
    id: 'mc_claude',
    label: 'Max plan',
    provider: 'claude',
    serverId: 'srv_1',
    webSearch: true,
};

const taskPolicy: RunnerSessionPolicy = {
    idleCompaction: false,
    kind: 'task',
    memoryPath: null,
    rulePaths: [],
    task: {
        captainHandle: null,
        driveFolders: ['projects/GEN/tasks/k3mq7xta'],
        issues: [],
        repo: null,
        shortId: 'k3mq7xta',
        startedByPerson: true,
        title: null,
    },
    warmIdleMs: 300_000,
};

function launch(connection: RunnerModelConnection) {
    return {
        agentDir: '/data/agents/agt_1',
        connection,
        instructions: 'You are Blippy.\n',
        modelId: 'claude-opus-4-5',
        reasoningEffort: 'default' as const,
    };
}

describe('Claude launch per connection', () => {
    test('the launch environment carries the run’s connection token and nothing from the runner', () => {
        expect(claudeLaunchFacts(launch(plan), 'fingerprint').environment).toEqual({
            CLAUDE_CODE_OAUTH_TOKEN: 'sk-ant-oat01-first',
            CLAUDE_CONFIG_DIR: '/data/agents/agt_1/claude',
            HOME: '/data/agents/agt_1/home',
            PATH: process.env.PATH,
        });
    });

    test('a changed token or another connection changes the warm-pool launch key', () => {
        const key = (connection: RunnerModelConnection) =>
            claudeLaunchKey(claudeLaunchFacts(launch(connection), 'fingerprint'));
        const rotated: RunnerModelConnection = {
            ...plan,
            credential: { kind: 'setup-token', token: 'sk-ant-oat01-second' },
        };

        expect(key({ ...plan })).toBe(key(plan));
        expect(new Set([key(plan), key(rotated), key({ ...plan, id: 'mc_other' })]).size).toBe(3);
    });

    test('changed instructions relaunch the warm session on an unrecorded system prompt', () => {
        const facts = claudeLaunchFacts(launch(plan), 'fingerprint');
        const renamed = { ...facts, instructions: 'You are Blippy, renamed.\n' };

        expect(claudeLaunchKey(renamed)).not.toBe(claudeLaunchKey(facts));
        expect(
            claudeQueryOptions(renamed, { cwd: '/home', resume: 'native-1', sessionId: 'native-1' })
        ).toMatchObject({
            resume: 'native-1',
            systemPrompt: { prompt: 'You are Blippy, renamed.\n', snapshot: false, type: 'custom' },
        });
    });

    test('a Task runs on Claude Code’s own prompt with Haus’s note appended, without its local memory', () => {
        const captain = claudeLaunchFacts(launch(plan), 'fingerprint');
        const facts = claudeLaunchFacts({ ...launch(plan), policy: taskPolicy }, 'fingerprint');

        expect(claudeLaunchKey(facts)).not.toBe(claudeLaunchKey(captain));
        expect(facts.environment.CLAUDE_CODE_DISABLE_AUTO_MEMORY).toBe('1');
        expect(
            claudeQueryOptions(facts, { cwd: '/home', sessionId: 'native-1' }).systemPrompt
        ).toEqual({
            append: 'You are Blippy.\n',
            preset: 'claude_code',
            snapshot: false,
            type: 'preset',
        });
    });

    test('a Claude run refuses a connection that is not a setup-token', () => {
        expect(() =>
            claudeLaunchFacts(
                launch({ ...plan, credential: { key: 'sk-or-key-0001', kind: 'api-key' } }),
                'fingerprint'
            )
        ).toThrow('A Claude run needs a setup-token connection, not api-key.');
    });
});

import { afterAll, expect, test } from 'bun:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
    type AgentSessionRecord,
    readAgentSession,
    resolveTurnSession,
    writeAgentSession,
} from './session-file.ts';

const root = await mkdtemp(join(tmpdir(), 'haus-runner-session-'));
afterAll(() => rm(root, { force: true, recursive: true }));

const stored: AgentSessionRecord = {
    bootstrapFingerprint: 'boot-1',
    deliveredMemoryDigest: 'memory-1',
    deliveredRuleDigests: { 'haus/AGENTS.md': 'rules-1' },
    generation: 3,
    harness: 'claude-agent-sdk',
    interruptedTurn: false,
    memoryCharacters: null,
    modelId: 'claude-sonnet-5',
    nativeSessionId: '6b0b7f1e-5f0e-4a43-9f0d-3d7c9b2c1a11',
};

const fresh = {
    bootstrapFingerprint: null,
    deliveredMemoryDigest: null,
    deliveredRuleDigests: {},
    harness: 'claude-agent-sdk',
    interruptedTurn: false,
    memoryCharacters: null,
    nativeSessionId: null,
} as const;

test('session.json round-trips through an atomic write', async () => {
    const agentDir = join(root, 'agents', 'agent-1');
    await writeAgentSession(agentDir, stored);
    expect(JSON.parse(await readFile(join(agentDir, 'session.json'), 'utf8'))).toEqual(stored);
    expect(await readAgentSession(agentDir)).toEqual(stored);
});

test('a missing or unreadable session.json reads as no session', async () => {
    expect(await readAgentSession(join(root, 'agents', 'nobody'))).toBeNull();
    const agentDir = join(root, 'agents', 'agent-2');
    await writeAgentSession(agentDir, stored);
    await writeFile(join(agentDir, 'session.json'), '{"generation":"two"}');
    expect(await readAgentSession(agentDir)).toBeNull();
});

test('a session.json naming an engine the runner does not have reads as no session', async () => {
    const agentDir = join(root, 'agents', 'agent-4');
    await writeAgentSession(agentDir, stored);
    await writeFile(
        join(agentDir, 'session.json'),
        JSON.stringify({ ...stored, harness: 'pi-durable' })
    );
    expect(await readAgentSession(agentDir)).toBeNull();
});

test('the same generation and model resumes the stored session', () => {
    expect(
        resolveTurnSession(stored, {
            generation: 3,
            harness: 'claude-agent-sdk',
            modelId: 'claude-sonnet-5',
        })
    ).toEqual(stored);
});

test('a new generation, a model change, or no record starts fresh with nothing to resume', () => {
    expect(
        resolveTurnSession(stored, {
            generation: 4,
            harness: 'claude-agent-sdk',
            modelId: 'claude-sonnet-5',
        })
    ).toEqual({ ...fresh, generation: 4, modelId: 'claude-sonnet-5' });
    expect(
        resolveTurnSession(stored, {
            generation: 3,
            harness: 'claude-agent-sdk',
            modelId: 'claude-opus-5',
        })
    ).toEqual({ ...fresh, generation: 3, modelId: 'claude-opus-5' });
    expect(
        resolveTurnSession(null, {
            generation: 1,
            harness: 'claude-agent-sdk',
            modelId: 'claude-haiku-4-5',
        })
    ).toEqual({ ...fresh, generation: 1, modelId: 'claude-haiku-4-5' });
});

test('the same model on another harness starts fresh, since neither reads the other’s session', () => {
    expect(
        resolveTurnSession(stored, {
            generation: 3,
            harness: 'antigravity',
            modelId: 'claude-sonnet-5',
        })
    ).toEqual({ ...fresh, generation: 3, harness: 'antigravity', modelId: 'claude-sonnet-5' });
});

test('a model change that crosses to Codex is the same reset, and the Codex record round-trips', async () => {
    const crossed = resolveTurnSession(stored, {
        generation: 3,
        harness: 'codex-app-server',
        modelId: 'gpt-5.6-sol',
    });
    const agentDir = join(root, 'agents', 'agent-3');
    await writeAgentSession(agentDir, { ...crossed, nativeSessionId: 'codex-thread-1' });

    expect(crossed).toEqual({
        ...fresh,
        generation: 3,
        harness: 'codex-app-server',
        modelId: 'gpt-5.6-sol',
    });
    expect(await readAgentSession(agentDir)).toEqual({
        ...crossed,
        nativeSessionId: 'codex-thread-1',
    });
});

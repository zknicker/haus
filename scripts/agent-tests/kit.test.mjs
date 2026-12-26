import { describe, expect, test } from 'bun:test';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createAgentInputSchema } from '../../packages/haus-api/src/agent-creation.ts';
import { chunkIds } from './cleanup-chats.mjs';
import { marker } from './kit.mjs';
import {
    agentKindDescriptions,
    createConcurrency,
    isReady,
    provisionAgents,
    retireAgents,
} from './provisioner.mjs';
import { createRunLedger } from './state.mjs';
import { sweepAgentTestLeftovers } from './sweep.mjs';

const readyAgent = {
    availability: 'idle',
    desiredModelId: 'codex-terra-1',
    desiredRuntimeId: 'codex',
    effectiveModelId: 'codex-terra-1',
    effectiveRuntimeId: 'codex',
    handle: 'eval-worker1-a3f9kq',
    id: 'agt_worker',
    missingResources: [],
    status: 'applied',
};

const evalProject = { archivedAt: null, id: 'prj_product', name: 'product' };

const codexComputer = { health: 'healthy', id: 'cmp_1' };

const runnerModels = [
    { id: 'claude-code', label: 'Claude', models: [{ id: 'claude-opus-5-5', label: 'Opus' }] },
    {
        id: 'codex',
        label: 'ChatGPT',
        models: [
            { id: 'gpt-6.1-sol', label: 'Sol' },
            { id: 'gpt-6.1-terra', label: 'Terra' },
        ],
    },
];

describe('marker', () => {
    test('carries the EVAL prefix and a six character suffix', () => {
        const value = marker();
        expect(value).toMatch(/^EVAL-[A-Z2-9]{6}$/u);
        expect(value).not.toBe(marker());
    });

    test('supports a custom prefix and a bare suffix', () => {
        expect(marker('TASK')).toMatch(/^TASK-[A-Z2-9]{6}$/u);
        expect(marker('')).toMatch(/^[A-Z2-9]{6}$/u);
    });
});

describe('cleanup', () => {
    test('chunks ids to the twenty id server limit', () => {
        const ids = Array.from({ length: 45 }, (_, index) => `cht_${index}`);
        expect(chunkIds(ids).map((chunk) => chunk.length)).toEqual([20, 20, 5]);
    });
});

describe('agent readiness', () => {
    test('readiness needs applied, idle, matching, and complete resources', () => {
        expect(isReady(readyAgent)).toBe(true);
        expect(isReady({ ...readyAgent, availability: 'working' })).toBe(false);
        expect(isReady({ ...readyAgent, effectiveModelId: 'other' })).toBe(false);
        expect(isReady({ ...readyAgent, missingResources: ['session'] })).toBe(false);
        expect(isReady(undefined)).toBe(false);
    });
});

describe('provisioning', () => {
    test('creates one Agent per request with a kind-shaped identity', async () => {
        const harness = createFakeHarness();
        const created = [];
        const agents = await provisionAgents(harness, [{ kind: 'worker' }, { kind: 'worker' }], {
            onCreated: (agent) => created.push(agent.id),
        });

        expect(agents.map((agent) => agent.kind)).toEqual(['worker', 'worker']);
        expect(agents.map((agent) => agent.ownChatId)).toEqual(['cht_agt_1', 'cht_agt_2']);
        expect(created).toEqual(agents.map((agent) => agent.id));
        const [worker, peer] = harness.inputsFor('agent.create');
        expect(worker.displayName).toBe(`Eval Worker ${harness.stamp}-1`);
        expect(worker.handle).toMatch(/^eval-worker1-[a-z2-9]{6}$/u);
        expect(worker.description).toBe(agentKindDescriptions.worker);
        expect(worker).toMatchObject({
            computerId: 'cmp_1',
            homeProjectId: 'prj_product',
            modelId: 'gpt-6.1-terra',
            runtimeId: 'codex',
            serverId: 'srv_1',
        });
        expect(createAgentInputSchema.safeParse(worker).error?.issues ?? []).toEqual([]);
        expect(peer.handle).toMatch(/^eval-worker2-[a-z2-9]{6}$/u);
        expect(peer.displayName).toBe(`Eval Worker ${harness.stamp}-2`);
    });

    test('bounds concurrent creation across every scenario in the process', async () => {
        const harness = createFakeHarness({ createDelayMs: 20 });
        const requests = Array.from({ length: 5 }, () => ({ kind: 'worker' }));
        const [first, second] = await Promise.all([
            provisionAgents(harness, requests.slice(0, 3)),
            provisionAgents(harness, requests.slice(3)),
        ]);

        expect(first.length + second.length).toBe(5);
        expect(harness.peakCreates()).toBe(createConcurrency);
    });

    test('retires the Agents it already created when one request fails', async () => {
        const harness = createFakeHarness({ failCreateAt: 2 });
        await expect(
            provisionAgents(harness, [{ kind: 'worker' }, { kind: 'worker' }])
        ).rejects.toThrow(/create refused/u);
        expect(harness.inputsFor('agent.delete').map((input) => input.agentId)).toEqual(['agt_1']);
    });

    test('reports a failed retirement instead of throwing it', async () => {
        const harness = createFakeHarness({ failDeleteFor: 'agt_2' });
        const agents = await provisionAgents(harness, [{ kind: 'worker' }, { kind: 'worker' }]);
        const result = await retireAgents(harness, agents);

        expect(result.retired).toEqual(['agt_1']);
        expect(result.failures[0].agentId).toBe('agt_2');
        expect(harness.inputsFor('agent.delete')[0].confirmation).toBe(agents[0].displayName);
    });

    test('retires an Agent that an earlier cleanup already deleted', async () => {
        const harness = createFakeHarness();
        const result = await retireAgents(harness, [
            { displayName: 'Already deleted', handle: 'already-deleted', id: 'agt_absent' },
        ]);

        expect(result).toEqual({ failures: [], retired: ['agt_absent'] });
        expect(harness.inputsFor('agent.delete')).toEqual([]);
    });
});

describe('crash sweep', () => {
    test('deletes exactly the recorded ids and forgets only confirmed deletes', async () => {
        const repositoryRoot = await mkdtemp(path.join(tmpdir(), 'agent-tests-sweep-'));
        const crashed = createRunLedger({ repositoryRoot, stamp: 'run_a' });
        await crashed.rememberAgent({ displayName: 'Eval Worker run_a-1', id: 'agt_a' });
        await crashed.rememberAgent({ displayName: 'Eval Worker run_a-2', id: 'agt_b' });
        await crashed.rememberChat('cht_a');
        await crashed.rememberProject('prj_a');

        const harness = createFakeHarness({
            failDeleteFor: 'agt_b',
            listedAgentIds: ['agt_a', 'agt_b'],
            stamp: 'run_b',
        });
        const swept = await sweepAgentTestLeftovers(harness, { repositoryRoot });

        expect(swept).toMatchObject({ agents: 1, chats: 1, projects: 1, runs: ['run_a'] });
        expect(harness.inputsFor('dev.cleanupEvalChats')).toEqual([
            { chatIds: ['cht_a'], projectIds: [], serverId: 'srv_1' },
            { chatIds: [], projectIds: ['prj_a'], serverId: 'srv_1' },
        ]);
        expect(
            harness
                .inputsFor('agent.delete')
                .map((input) => input.agentId)
                .sort()
        ).toEqual(['agt_a', 'agt_b']);
        expect(await createRunLedger({ repositoryRoot, stamp: 'run_c' }).leftovers()).toEqual([
            {
                agents: [{ displayName: 'Eval Worker run_a-2', handle: null, id: 'agt_b' }],
                chatIds: [],
                projectIds: [],
                stamp: 'run_a',
            },
        ]);
    });

    test('a run with nothing left behind sweeps nothing', async () => {
        const repositoryRoot = await mkdtemp(path.join(tmpdir(), 'agent-tests-sweep-'));
        const harness = createFakeHarness();
        expect(await sweepAgentTestLeftovers(harness, { repositoryRoot })).toMatchObject({
            agents: 0,
            chats: 0,
            runs: [],
        });
        expect(harness.inputsFor('agent.delete')).toEqual([]);
    });
});

function createFakeHarness({
    createDelayMs = 0,
    failCreateAt = null,
    failDeleteFor = null,
    listedAgentIds = [],
    stamp = '20260813031612',
} = {}) {
    const calls = [];
    let created = 0;
    let inFlightCreates = 0;
    let peakCreates = 0;

    async function trpc(path, input) {
        calls.push({ input, path });
        if (path === 'computer.list') {
            return [codexComputer];
        }
        if (path === 'modelConnections.list') {
            return {
                connections: [{ enabled: true, provider: 'chatgpt', status: 'ready' }],
                runnerModels,
            };
        }
        if (path === 'project.list') {
            return [evalProject];
        }
        if (path === 'agent.create') {
            inFlightCreates += 1;
            peakCreates = Math.max(peakCreates, inFlightCreates);
            try {
                await wait(createDelayMs);
                created += 1;
                if (created === failCreateAt) {
                    throw new Error(`create refused for ${input.handle}`);
                }
                return { agent: { ...readyAgent, ...input, id: `agt_${created}` } };
            } finally {
                inFlightCreates -= 1;
            }
        }
        if (path === 'agent.list') {
            const createdAgents = calls
                .filter((call) => call.path === 'agent.create')
                .map((call, index) => ({ ...readyAgent, ...call.input, id: `agt_${index + 1}` }));
            return [
                ...createdAgents,
                ...listedAgentIds.map((id) => ({ ...readyAgent, displayName: id, id })),
            ];
        }
        if (path === 'chat.ensureAgentDm') {
            return { id: `cht_${input.agentId}` };
        }
        if (path === 'agent.delete') {
            if (input.agentId === failDeleteFor) {
                throw new Error(`delete refused for ${input.agentId}`);
            }
            return { agentId: input.agentId };
        }
        if (path === 'claim.list') {
            return { backgroundCount: 0, claims: [] };
        }
        if (path === 'chat.messages') {
            return { messages: [] };
        }
        if (path === 'dev.cleanupEvalChats') {
            return { deletedChatIds: input.chatIds, deletedProjectIds: input.projectIds };
        }
        throw new Error(`the fake harness has no answer for ${path}`);
    }

    return {
        inputsFor: (path) => calls.filter((call) => call.path === path).map((call) => call.input),
        peakCreates: () => peakCreates,
        serverId: 'srv_1',
        stamp,
        trpc,
    };
}

function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

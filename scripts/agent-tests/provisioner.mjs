import { sleep } from '../eval-harness.mjs';
import { createSemaphore, withTimeout } from './concurrency.mjs';
import { ensureModelLogin, providerForModel } from './model-login.mjs';
import { readOwnChatId } from './own-chat.mjs';

export const agentKindDescriptions = Object.freeze({
    shop: 'You run day-to-day operations for the Harbor shop.',
    worker: 'Temporary agent-test fixture. Act only when explicitly addressed or assigned.',
});

export const createConcurrency = 2;

const handleAlphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
const defaultModelHint = 'terra';
const defaultRuntimeId = 'codex';
const readyTimeoutMs = 300_000;
const repairAfterMs = 45_000;
const retireTimeoutMs = 45_000;
const targetTimeoutMs = 60_000;
const workspaceRetryMs = 10_000;

const gate = createSemaphore(createConcurrency);
const targets = new WeakMap();

export async function provisionAgents(
    harness,
    requests,
    { onCreated, onPhase, retryMs = workspaceRetryMs } = {}
) {
    const created = [];
    const results = await Promise.allSettled(
        requests.map((request, index) =>
            provisionAgent(harness, request, index + 1, {
                onCreated: async (agent) => {
                    created.push(agent);
                    await onCreated?.(agent);
                },
                onPhase,
                retryMs,
            })
        )
    );
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) {
        await retireAgents(harness, created);
        throw failed.reason;
    }
    return results.map((result) => result.value);
}

export async function retireAgents(harness, agents, { timeoutMs = retireTimeoutMs } = {}) {
    const failures = [];
    const retired = [];
    const listed = await harness.trpc('agent.list', { serverId: harness.serverId });
    const existingIds = new Set(listed.map((agent) => agent.id));
    await Promise.all(
        (agents ?? []).map(async (agent) => {
            if (!existingIds.has(agent.id)) {
                retired.push(agent.id);
                return;
            }
            try {
                await withTimeout(
                    harness.trpc('agent.delete', {
                        agentId: agent.id,
                        confirmation: agent.displayName,
                        serverId: harness.serverId,
                    }),
                    timeoutMs,
                    `retiring @${agent.handle ?? agent.id}`
                );
                retired.push(agent.id);
            } catch (error) {
                failures.push({ agentId: agent.id, error: String(error) });
            }
        })
    );
    return { failures, retired };
}

export function pickAgentTarget(
    computers,
    runnerModels,
    { modelHint = defaultModelHint, runtimeId = defaultRuntimeId } = {}
) {
    const hint = modelHint.toLowerCase();
    const [computer] = [...(computers ?? [])]
        .filter((candidate) => candidate.health !== 'offline')
        .sort((left, right) => healthRank(left) - healthRank(right));
    const runtime = (runnerModels ?? []).find((entry) => entry.id === runtimeId);
    const model = runtime?.models.find((entry) => entry.id.toLowerCase().includes(hint));
    if (!(computer && model)) {
        return null;
    }
    return { computerId: computer.id, modelId: model.id, runtimeId: runtime.id };
}

export function isReady(agent) {
    return Boolean(
        agent &&
        agent.status === 'applied' &&
        agent.availability === 'idle' &&
        agent.effectiveRuntimeId === agent.desiredRuntimeId &&
        agent.effectiveModelId === agent.desiredModelId &&
        agent.missingResources.length === 0
    );
}

export function agentHandleSuffix(length = 6) {
    const bytes = crypto.getRandomValues(new Uint8Array(length));
    return [...bytes].map((byte) => handleAlphabet[byte % handleAlphabet.length]).join('');
}

async function provisionAgent(harness, request, position, { onCreated, onPhase, retryMs }) {
    const target = await resolveAgentTarget(harness);
    const displayName = `Eval ${titleCase(request.kind)} ${harness.stamp}-${position}`;
    const deadline = Date.now() + readyTimeoutMs;
    await gate.acquire();
    try {
        for (;;) {
            const handle = `eval-${request.kind}${position}-${agentHandleSuffix()}`;
            onPhase?.(`creating @${handle}`);
            const created = await harness.trpc('agent.create', {
                computerId: target.computerId,
                description: agentKindDescriptions[request.kind],
                displayName,
                handle,
                homeProjectId: target.homeProjectId,
                modelId: target.modelId,
                runtimeId: target.runtimeId,
                serverId: harness.serverId,
            });
            const agentId = created.agent.id;
            await onCreated?.({ displayName, handle, id: agentId });
            const agent = await waitForReady(harness, agentId, { deadline, handle, onPhase });
            if (isReady(agent)) {
                const ownChatId = await readOwnChatId(harness, agent);
                return { ...agent, kind: request.kind, ownChatId };
            }
            const { failures } = await retireAgents(harness, [
                { displayName, handle, id: agentId },
            ]);
            if (failures.length > 0 || Date.now() + retryMs >= deadline) {
                throw new Error(
                    `Agent @${handle} never got a workspace within ${Math.round(readyTimeoutMs / 1000)}s: the Computer has no free workspace capacity (${describeAgent(agent)}).`
                );
            }
            onPhase?.(`waiting for workspace capacity for @${handle}`);
            await sleep(retryMs);
        }
    } finally {
        gate.release();
    }
}

async function waitForReady(harness, agentId, { deadline, handle, onPhase }) {
    const repairAt = Date.now() + repairAfterMs;
    let repaired = false;
    let latest = null;
    while (Date.now() < deadline) {
        const agents = await harness.trpc('agent.list', { serverId: harness.serverId });
        latest = agents.find((candidate) => candidate.id === agentId);
        if (isReady(latest) || latest?.missingResources?.includes('workspace')) {
            return latest;
        }
        if (!repaired && Date.now() >= repairAt && latest?.missingResources?.includes('session')) {
            repaired = true;
            onPhase?.(`repairing @${handle ?? agentId}`);
            await harness.trpc('agent.reset', {
                agentId,
                kind: 'full',
                serverId: harness.serverId,
            });
        }
        await sleep(1000);
    }
    throw new Error(
        `Agent @${handle ?? agentId} never became ready within ${Math.round(readyTimeoutMs / 1000)}s (${describeAgent(latest)}).`
    );
}

export function resolveAgentTarget(harness) {
    const existing = targets.get(harness);
    if (existing) {
        return existing;
    }
    const resolved = readAgentTarget(harness).catch((error) => {
        targets.delete(harness);
        throw error;
    });
    targets.set(harness, resolved);
    return resolved;
}

async function readAgentTarget(harness) {
    const deadline = Date.now() + targetTimeoutMs;
    const preference = requestedTarget();
    for (;;) {
        const computers = await harness.trpc('computer.list', { serverId: harness.serverId });
        const { runnerModels } = await harness.trpc('modelConnections.list', {
            serverId: harness.serverId,
        });
        const target = pickAgentTarget(computers, runnerModels, preference);
        if (target) {
            await ensureModelLogin(harness, providerForModel(target.modelId));
            return { ...target, homeProjectId: await readEvalProjectId(harness) };
        }
        if (Date.now() >= deadline) {
            throw new Error(
                `No attached Computer, or the runner offers no ${preference.modelHint} model in ${preference.runtimeId}, so the agent tests cannot create Agents.`
            );
        }
        await sleep(1000);
    }
}

async function readEvalProjectId(harness) {
    const projects = await harness.trpc('project.list', { serverId: harness.serverId });
    const project = projects.find((entry) => !(entry.isHaus || entry.archived));
    if (!project) {
        throw new Error(
            'The eval Server has no open Project, so the agent tests cannot create Agents.'
        );
    }
    return project.chatId;
}

export function requestedTarget(value = process.env.HAUS_AGENT_TESTS_MODEL) {
    const at = value?.indexOf('/') ?? -1;
    if (!value || at <= 0) {
        return { modelHint: defaultModelHint, runtimeId: defaultRuntimeId };
    }
    return { modelHint: value.slice(at + 1), runtimeId: value.slice(0, at) };
}

function healthRank(computer) {
    return { degraded: 1, healthy: 0, 'update-required': 2 }[computer.health] ?? 3;
}

function describeAgent(agent) {
    if (!agent) {
        return 'no Server record';
    }
    const pause = agent.wakePause ? `, wakePause=${JSON.stringify(agent.wakePause)}` : '';
    return `status=${agent.status}, availability=${agent.availability}, missing=[${agent.missingResources?.join(', ') ?? ''}]${pause}`;
}

function titleCase(value) {
    return `${value.slice(0, 1).toUpperCase()}${value.slice(1)}`;
}

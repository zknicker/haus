import { cleanupEvalChats } from './cleanup-chats.mjs';
import { createEvalChannel, createEvalProject } from './eval-project.mjs';
import { provisionAgents, retireAgents } from './provisioner.mjs';
import { waitForQuiet } from './quiet.mjs';
import { createRunLedger } from './state.mjs';
import { createTurnObserver } from './turns.mjs';

const markerAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const contexts = new WeakMap();

export function createAgentTestKit(
    harness,
    { repositoryRoot = process.cwd(), scenarioName = 'agent-test' } = {}
) {
    const context = resolveContext(harness, repositoryRoot);
    const { ledger, observer, serverId, trpc } = context;
    const observedMessages = new Map();
    const observedTurns = [];
    const ownedChats = new Map();
    const ownedProjects = new Set();
    const provisioned = [];

    function record(messages) {
        for (const message of messages) {
            observedMessages.set(message.id, {
                author: message.author,
                body: message.body,
                chatId: message.chatId,
                content: message.content,
                createdAt: message.createdAt,
                id: message.id,
                sequence: message.sequence,
            });
        }
        return messages;
    }

    async function readMessages(chatId) {
        return record(await harness.readMessages(chatId));
    }

    async function trackChat(chatId, { name = null } = {}) {
        ownedChats.set(chatId, name);
        await ledger.rememberChat(chatId);
        return chatId;
    }

    async function createChannel({ agentIds, name } = {}) {
        const chat = await createEvalChannel(harness, { agentIds, name: name ?? placeName() });
        await trackChat(chat.id, { name: chat.name });
        return chat;
    }

    async function createProject({ agentIds, name } = {}) {
        const project = await createEvalProject(harness, { agentIds, name: name ?? placeName() });
        ownedProjects.add(project.id);
        await ledger.rememberProject(project.id);
        return project;
    }

    function placeName() {
        return `eval-${context.stamp.slice(-6)}-${marker('').toLowerCase()}`;
    }

    async function settleTurn(agentId, options = {}) {
        const turn = await observer.settleTurn(agentId, options);
        observedTurns.push(turn);
        return turn;
    }

    async function provision(requests, { onPhase } = {}) {
        const agents = await provisionAgents(harness, requests, {
            onCreated: (agent) => ledger.rememberAgent(agent),
            onPhase,
        });
        provisioned.push(...agents);
        onPhase?.('waiting out the greeting');
        await Promise.all(
            agents.map((agent) =>
                waitForQuiet(() => observer.deliveryState(agent.id), { label: `@${agent.handle}` })
            )
        );
        return agents;
    }

    async function retire() {
        const result = await retireAgents(harness, provisioned);
        if (result.retired.length > 0) {
            await ledger.forgetAgents(result.retired);
        }
        provisioned.length = 0;
        return result;
    }

    async function cleanup() {
        const deleted = await cleanupEvalChats(
            { serverId, trpc },
            { chatIds: ownedChats.keys(), projectIds: ownedProjects }
        );
        await ledger.forgetPlaces(deleted);
        ownedChats.clear();
        ownedProjects.clear();
        return deleted;
    }

    return {
        authoredBy: harness.authoredBy,
        cleanup,
        createChannel,
        createProject,
        harness,
        marker,
        provision,
        readHead: (chatId) => harness.readHead(chatId),
        readMessages,
        retire,
        scenarioName,
        serverId,
        settleTurn,
        stamp: context.stamp,
        trackChat,
        transcript: () => ({
            chats: [...ownedChats.entries()].map(([id, name]) => ({ id, name })),
            messages: [...observedMessages.values()].sort(byCreatedAt),
            turns: observedTurns,
        }),
        trpc,
        turns: observer,
    };
}

export function marker(prefix = 'EVAL') {
    const bytes = crypto.getRandomValues(new Uint8Array(6));
    const suffix = [...bytes].map((byte) => markerAlphabet[byte % markerAlphabet.length]).join('');
    return prefix ? `${prefix}-${suffix}` : suffix;
}

function resolveContext(harness, repositoryRoot) {
    const existing = contexts.get(harness);
    if (existing) {
        return existing;
    }
    const context = {
        ledger: createRunLedger({ repositoryRoot, stamp: harness.stamp }),
        observer: createTurnObserver({ serverId: harness.serverId, trpc: harness.trpc }),
        serverId: harness.serverId,
        stamp: harness.stamp,
        trpc: harness.trpc,
    };
    contexts.set(harness, context);
    return context;
}

function byCreatedAt(left, right) {
    const delta = Date.parse(left.createdAt) - Date.parse(right.createdAt);
    return delta === 0 ? left.sequence - right.sequence : delta;
}

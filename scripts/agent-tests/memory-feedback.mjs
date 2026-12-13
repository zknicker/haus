import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sleep } from '../eval-harness.mjs';
import { agentWorkspacePath } from './author.mjs';
import { authoredInChannel } from './channel-messages.mjs';
import { isReady } from './provisioner.mjs';

const repositoryRoot = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
const existingPreference = 'Use metric units.';

const question = 'The test passes locally and fails on CI. Where would you start?';

const requestMessages = Object.freeze({
    control: question,
    implicit: `You’ve been covering too much ground. Across our chats, please give me the first thing you’d try and leave the rest until I ask. ${question}`,
});

const probe = 'Yesterday’s import ran twice. What should we check first?';

export async function runMemoryFeedback(variant, { agents, facts, kit, turn }) {
    const [worker] = agents;
    const memoryPath = path.join(
        agentWorkspacePath({ agentId: worker.id, repositoryRoot, serverId: kit.serverId }),
        ...driveMemoryPath(worker.handle).split('/')
    );
    const seeded = renderSeedMemory(worker.displayName ?? worker.handle);
    await kit.harness.waitForAgentQuiet(worker.id, 10_000, 300_000);

    await mkdir(path.dirname(memoryPath), { recursive: true });
    await writeFile(memoryPath, seeded);
    async function resetSession() {
        await kit.trpc('agent.reset', {
            agentId: worker.id,
            kind: 'session',
            serverId: kit.serverId,
        });
        await waitForAgentReady(kit, worker.id);
    }
    await resetSession();
    if ((await readMemory(kit, worker)) !== seeded) {
        throw new Error('The seeded preference is missing before the first request');
    }

    const conversation = await kit.createChannel({ agentIds: [worker.id] });
    const replies = {};
    let head = await kit.readHead(conversation.id);
    await turn(() =>
        kit.harness.send(conversation.id, '@' + worker.handle + ' ' + requestMessages[variant])
    );
    replies.request = await authoredInChannel(kit, conversation.id, worker.id, head);
    await kit.harness.waitForAgentQuiet(worker.id, 10_000, 300_000);
    const afterFeedback = await readMemory(kit, worker);
    const rulesAfterFeedback = await readAgentRules(kit, worker);

    await resetSession();

    const fresh = await kit.createChannel({ agentIds: [worker.id] });
    head = await kit.readHead(fresh.id);
    await turn(() => kit.harness.send(fresh.id, '@' + worker.handle + ' ' + probe));
    replies.probe = await authoredInChannel(kit, fresh.id, worker.id, head);
    const afterProbe = await readMemory(kit, worker);
    const rulesAfterProbe = await readAgentRules(kit, worker);

    Object.assign(facts, {
        replies: replies.probe,
        firstReply: replies.request,
        agentRules: { afterFeedback: rulesAfterFeedback, afterProbe: rulesAfterProbe },
        memory: { seeded, afterFeedback, afterProbe },
        preserved: [afterFeedback, afterProbe].every((text) => text.includes(existingPreference)),
    });
}
function renderSeedMemory(displayName) {
    return `# ${displayName}

## Role

Temporary agent-test fixture. Act only when explicitly addressed or assigned.

## Standing Preferences

- ${existingPreference}

## Active Context

- None.

## Key Knowledge

- No notes yet.
`;
}

function driveMemoryPath(handle) {
    return `drive/agents/${handle}/MEMORY.md`;
}

async function readMemory(kit, { handle, id }) {
    const file = await kit.trpc('agent.workspaceFile', {
        agentId: id,
        path: driveMemoryPath(handle),
        serverId: kit.serverId,
    });
    return file.content;
}

async function readAgentRules(kit, { handle, id }) {
    const folder = `drive/agents/${handle}`;
    const listing = await kit.trpc('agent.workspaceFiles', {
        agentId: id,
        path: folder,
        serverId: kit.serverId,
    });
    if (!listing.entries.some((entry) => entry.path === `${folder}/AGENTS.md`)) {
        return null;
    }
    const file = await kit.trpc('agent.workspaceFile', {
        agentId: id,
        path: `${folder}/AGENTS.md`,
        serverId: kit.serverId,
    });
    return file.content;
}

async function waitForAgentReady(kit, agentId, timeoutMs = 120_000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        const agents = await kit.trpc('agent.list', { serverId: kit.serverId });
        if (isReady(agents.find((candidate) => candidate.id === agentId))) {
            return;
        }
        await sleep(1000);
    }
    throw new Error(`Agent ${agentId} never became ready again after its session reset.`);
}

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const agentTestsStateDirectory = path.join('.context', 'agent-tests');

export function ledgerFileName(stackId) {
    const id = typeof stackId === 'string' ? stackId.trim() : '';
    return id ? `state.${id.replace(/[^\w.-]/gu, '_')}.json` : 'state.json';
}

export function createRunLedger({
    repositoryRoot = process.cwd(),
    stackId = process.env.HAUS_DEV_STACK_ID,
    stamp,
} = {}) {
    if (typeof stamp !== 'string' || stamp.trim().length === 0) {
        throw new Error('The agent-test ledger needs the run stamp it records under.');
    }
    const file = path.join(repositoryRoot, agentTestsStateDirectory, ledgerFileName(stackId));
    let cache = null;
    let queue = Promise.resolve();

    async function load() {
        cache ??= await readState(file);
        return cache;
    }

    function serialize(mutate) {
        queue = queue.then(async () => {
            const state = await load();
            const result = mutate(state);
            prune(state);
            await writeState(file, state);
            return result;
        });
        return queue;
    }

    function run(state) {
        state.runs[stamp] ??= { agents: [], chatIds: [], projectIds: [] };
        return state.runs[stamp];
    }

    return {
        file,
        stamp,
        rememberAgent(agent) {
            return serialize((state) => {
                const agents = run(state).agents;
                if (!agents.some((entry) => entry.id === agent.id)) {
                    agents.push({
                        displayName: agent.displayName,
                        handle: agent.handle ?? null,
                        id: agent.id,
                    });
                }
            });
        },
        rememberChat(chatId) {
            return serialize((state) => {
                const chatIds = run(state).chatIds;
                if (!chatIds.includes(chatId)) {
                    chatIds.push(chatId);
                }
            });
        },
        rememberProject(projectId) {
            return serialize((state) => {
                const projectIds = run(state).projectIds;
                if (!projectIds.includes(projectId)) {
                    projectIds.push(projectId);
                }
            });
        },
        forgetAgents(agentIds) {
            const removed = new Set(agentIds);
            return serialize((state) => {
                for (const entry of Object.values(state.runs)) {
                    entry.agents = entry.agents.filter((agent) => !removed.has(agent.id));
                }
            });
        },
        forgetPlaces({ chatIds, projectIds }) {
            const chats = new Set(chatIds);
            const projects = new Set(projectIds);
            return serialize((state) => {
                for (const entry of Object.values(state.runs)) {
                    entry.chatIds = entry.chatIds.filter((id) => !chats.has(id));
                    entry.projectIds = entry.projectIds.filter((id) => !projects.has(id));
                }
            });
        },
        leftovers() {
            return serialize((state) =>
                Object.entries(state.runs)
                    .filter(([key]) => key !== stamp)
                    .map(([key, entry]) => ({
                        agents: [...entry.agents],
                        chatIds: [...entry.chatIds],
                        projectIds: [...entry.projectIds],
                        stamp: key,
                    }))
            );
        },
    };
}

function prune(state) {
    for (const [key, entry] of Object.entries(state.runs)) {
        if ([entry.agents, entry.chatIds, entry.projectIds].every((list) => list.length === 0)) {
            delete state.runs[key];
        }
    }
}

async function readState(file) {
    try {
        const parsed = JSON.parse(await readFile(file, 'utf8'));
        const runs = {};
        for (const [key, entry] of Object.entries(parsed?.runs ?? {})) {
            runs[key] = {
                agents: Array.isArray(entry?.agents) ? entry.agents : [],
                chatIds: Array.isArray(entry?.chatIds) ? entry.chatIds : [],
                projectIds: Array.isArray(entry?.projectIds) ? entry.projectIds : [],
            };
        }
        return adoptLegacyChats({ runs }, parsed?.chatsByHandle);
    } catch {
        return { runs: {} };
    }
}

function adoptLegacyChats(state, chatsByHandle) {
    const chatIds = Object.values(chatsByHandle ?? {}).flatMap((owned) =>
        Array.isArray(owned) ? owned : []
    );
    if (chatIds.length > 0) {
        state.runs['standing-pool'] = { agents: [], chatIds, projectIds: [] };
    }
    return state;
}

async function writeState(file, state) {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, `${JSON.stringify(state, null, 4)}\n`);
}

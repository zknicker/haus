import { sleep } from '../eval-harness.mjs';
import { waitForQuiet } from './quiet.mjs';
const quietPollMs = 2000;

export async function awaitQuiet(kit, agentId, { within = 120_000 } = {}) {
    await waitForQuiet(() => kit.turns.deliveryState(agentId), {
        label: `Agent ${agentId}`,
        within,
    });
}

export async function turnsSince(kit, agentId, since, { within = 600_000 } = {}) {
    const deadline = Date.now() + within;
    while (Date.now() < deadline) {
        const turns = (await kit.turns.listTurns(agentId)).filter(
            (turn) => Date.parse(turn.startedAt) >= Date.parse(since)
        );
        if (turns.length > 0) {
            await awaitQuiet(kit, agentId, { within: Math.max(deadline - Date.now(), 1) });
            return (await kit.turns.listTurns(agentId)).filter(
                (turn) => Date.parse(turn.startedAt) >= Date.parse(since)
            );
        }
        await sleep(quietPollMs);
    }
    throw new Error(
        `Agent ${agentId} started no turn after ${since} within ${Math.round(within / 1000)}s.`
    );
}

export async function crewStartedBy(kit, agentId, since) {
    const lists = await Promise.all(
        [false, true].map((archived) => kit.trpc('task.list', { archived, serverId: kit.serverId }))
    );
    return lists
        .flat()
        .filter(
            (task) =>
                task.createdBy.kind === 'agent' &&
                task.createdBy.agentId === agentId &&
                Date.parse(task.createdAt) >= Date.parse(since)
        );
}

export async function runTasksOnAgentMachine(kit, { agent, projectId }) {
    await kit.trpc('project.setDefaultMachine', {
        computerId: agent.computerId,
        projectId,
        serverId: kit.serverId,
    });
}

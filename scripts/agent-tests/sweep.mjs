import { cleanupEvalChats } from './cleanup-chats.mjs';
import { retireAgents } from './provisioner.mjs';
import { createRunLedger } from './state.mjs';

export async function sweepAgentTestLeftovers(harness, { repositoryRoot = process.cwd() } = {}) {
    const ledger = createRunLedger({ repositoryRoot, stamp: harness.stamp });
    const leftovers = await ledger.leftovers();
    const swept = { agents: 0, chats: 0, failures: [], projects: 0, runs: [] };

    for (const run of leftovers) {
        const places = await sweepPlaces(harness, run, swept);
        const { failures, retired } = await retireAgents(harness, run.agents);
        swept.failures.push(...failures.map((failure) => failure.error));
        swept.agents += retired.length;
        swept.chats += places.chatIds.length;
        swept.projects += places.projectIds.length;
        const sweptPlaces = places.chatIds.length + places.projectIds.length;
        if (sweptPlaces > 0) {
            await ledger.forgetPlaces(places);
        }
        if (retired.length > 0) {
            await ledger.forgetAgents(retired);
        }
        if (sweptPlaces > 0 || retired.length > 0) {
            swept.runs.push(run.stamp);
        }
    }
    return swept;
}

export function describeSweep(swept) {
    if (swept.runs.length === 0 && swept.failures.length === 0) {
        return null;
    }
    const failed = swept.failures.length > 0 ? `, ${swept.failures.length} deferred` : '';
    return `swept ${swept.agents} Agent(s), ${swept.chats} chat(s) and ${swept.projects} Project(s) left by ${swept.runs.length} earlier run(s)${failed}`;
}

async function sweepPlaces(harness, run, swept) {
    try {
        return await cleanupEvalChats({ serverId: harness.serverId, trpc: harness.trpc }, run);
    } catch (error) {
        swept.failures.push(String(error));
        return { chatIds: [], projectIds: [] };
    }
}

import type { Trigger } from '@haus/api';
import { syncArmedGithubTrigger } from '../github/trigger-problem-sync.ts';
import type { GithubTriggerProblemEntered } from '../github/trigger-problems.ts';
import type { HausDatabase } from '../postgres/connection.ts';

export type TriggerProblemEntered = GithubTriggerProblemEntered;

export async function deriveProblemOnArm(
    tx: HausDatabase,
    trigger: Trigger,
    input: { now: Date; serverId: string }
): Promise<TriggerProblemEntered[]> {
    if (trigger.kind === 'github') {
        return await syncArmedGithubTrigger(tx, { ...input, triggerId: trigger.id });
    }
    return [];
}

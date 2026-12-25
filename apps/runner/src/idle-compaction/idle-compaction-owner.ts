import type { RuntimeLaunch } from '../turn/runtime-driver.ts';
import type { IdleCompactionOwner } from './idle-compaction.ts';

export function idleCompactionOwner(launch: RuntimeLaunch) {
    if (!launch.runtimeId) {
        return null;
    }
    const idleOwner: IdleCompactionOwner = {
        agentDir: launch.agentDir,
        agentId: launch.agentId,
        context: {
            instructions: launch.instructions,
            skillListing: launch.skillListing,
            start: {
                agentId: launch.agentId,
                modelId: launch.modelId,
                runId: launch.runId,
                sessionGeneration: launch.sessionGeneration,
            },
        },
        runtimeId: launch.runtimeId,
    };
    return idleOwner;
}

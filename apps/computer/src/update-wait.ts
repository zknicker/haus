import { invocationTimeoutMs } from '@haus/api';
import {
    type LiveAgentWork,
    type LiveAgentWorkKind,
    readLiveAgentWork,
} from './live-agent-work.ts';

export const liveWorkWaitMs = invocationTimeoutMs.max;
const pollMs = 1000;

export async function waitForLiveWork(input: {
    dataRoot: string;
    kind: LiveAgentWorkKind;
    limitMs: number;
    report(activeAgentCount: number): Promise<void>;
}) {
    const deadline = Date.now() + input.limitMs;
    let quiet = input.kind === 'process';
    let live = await readLiveAgentWork(input.dataRoot, input.kind);
    for (;;) {
        await input.report(new Set(live.map(({ agentId }) => agentId)).size);
        if ((live.length === 0 && quiet) || Date.now() >= deadline) {
            return;
        }
        quiet = live.length === 0;
        await Bun.sleep(pollMs);
        live = quiet ? await readLiveAgentWork(input.dataRoot, input.kind) : await stillLive(live);
    }
}

async function stillLive(live: readonly LiveAgentWork[]) {
    const checks = await Promise.all(live.map((work) => work.isLive()));
    return live.filter((_work, index) => checks[index]);
}

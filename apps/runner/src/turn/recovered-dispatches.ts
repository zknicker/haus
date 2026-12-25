import type { RecoveredDispatch } from '../dispatch/ledger.ts';
import { readComputerExecutionJournal } from '../journal/execution-journal/execution-journal.ts';
import { unknownToolCalls } from './unknown-tool-calls.ts';

const longestCall = 300;

export async function recoverDispatches(
    dispatches: readonly RecoveredDispatch[],
    input: {
        log: (line: string) => void;
        paths: (agentId: string) => { agentDir: string; runtimeDir: string };
    }
) {
    const byAgent = new Map<string, string[]>();
    for (const dispatch of dispatches) {
        const { agentId, key } = dispatch;
        input.log(
            `Runner recovered dispatch ${key.runId}:${key.toolCallId}:${key.seq} for ${agentId} as unknown.`
        );
        const call = await calledAs(dispatch, input.paths(agentId).agentDir).catch(
            (error: unknown) => {
                input.log(`Runner could not name the call ${key.toolCallId}: ${String(error)}`);
                return dispatch.kind;
            }
        );
        byAgent.set(agentId, [...(byAgent.get(agentId) ?? []), call]);
    }
    for (const [agentId, calls] of byAgent) {
        await unknownToolCalls(input.paths(agentId).runtimeDir).add(calls);
    }
}

async function calledAs({ key, kind }: RecoveredDispatch, agentDir: string) {
    const journal = await readComputerExecutionJournal(agentDir, key.runId);
    const tool = journal?.tools.find(({ toolCallId }) => toolCallId === key.toolCallId);
    const text = tool ? `${tool.toolName} ${JSON.stringify(tool.input ?? {})}` : kind;
    return text.length > longestCall ? `${text.slice(0, longestCall).toWellFormed()}…` : text;
}

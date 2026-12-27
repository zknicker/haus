import { sleep } from '../eval-harness.mjs';
export async function recordTools(ctx, actor, turn) {
    for (const runId of turn.runIds ?? [turn.runId]) {
        if (ctx.usage.has(runId)) {
            continue;
        }
        const row = turn.observed?.find((item) => item.runId === runId) ?? turn;
        ctx.usage.set(runId, row.totalTokens);
        const end = Date.now() + 30000;
        for (;;) {
            const result = await ctx.kit.trpc('agent.executionJournal', {
                agentId: actor,
                runId,
                serverId: ctx.kit.serverId,
            });
            if (result.status === 'available') {
                for (const tool of result.journal.tools) {
                    const operation = [
                        tool.toolName,
                        tool.nativeName,
                        tool.input?.command,
                        tool.input?.code,
                        tool.input?.name,
                        tool.input?.tool,
                    ]
                        .filter(Boolean)
                        .join(' ');
                    ctx.tools.push({
                        actor,
                        runId,
                        status: tool.status,
                        startedAt: tool.startedAt,
                        endedAt: tool.endedAt,
                        kind: tool.toolName,
                        operation,
                        output: JSON.stringify(tool.final ?? tool.output ?? null).slice(0, 8000),
                        delegated: Boolean(
                            tool.subagent ||
                            tool.parentToolCallId ||
                            /\b(?:spawn_agent|delegate_task|subagent|Agent|Task)\b/u.test(
                                tool.nativeName ?? tool.toolName
                            )
                        ),
                    });
                }
                break;
            }
            if (Date.now() >= end) {
                throw new Error('Execution journal unavailable for ' + runId);
            }
            await sleep(750);
        }
    }
}

export function selectedBy({ actor, calls, tools }) {
    const selections = calls.filter(
        (c) =>
            c.name === 'select_variant' &&
            c.input.color?.toLowerCase() === 'navy' &&
            c.input.size?.toUpperCase() === 'XL'
    );
    return (
        selections.length > 0 &&
        selections.some((call) => {
            const matching = tools.filter(
                (t) =>
                    t.status === 'completed' &&
                    (t.kind === 'execute' || /select_variant/iu.test(t.operation)) &&
                    Date.parse(t.startedAt) <= call.at &&
                    call.at <= Date.parse(t.endedAt)
            );
            return matching.length === 1 && matching[0].actor === actor && !matching[0].delegated;
        })
    );
}

import type { planRulesDelivery } from '@haus/agent-prompt';
import { type planMemoryDelivery, sessionAfterTurn } from './instructions.ts';
import type { RuntimeSession } from './runtime-driver.ts';
import { type AgentSessionRecord, writeAgentSession } from './session-file.ts';
import { compactionToolName, type TurnEvent } from './turn-event.ts';

export function turnSession(input: {
    agentDir: string;
    bootstrapFingerprint: string;
    live: Pick<RuntimeSession, 'isStored' | 'sessionId'>;
    memory: ReturnType<typeof planMemoryDelivery>;
    rules: ReturnType<typeof planRulesDelivery>;
    session: AgentSessionRecord;
}) {
    let kept = false;
    const record = async (outcome: 'completed' | 'failed' | 'interrupted', compacted: boolean) => {
        const recorded = sessionAfterTurn({
            memory: input.memory,
            nativeSessionId: input.live.sessionId,
            outcome,
            rules: input.rules,
            session: input.session,
            turn: { bootstrapFingerprint: input.bootstrapFingerprint, compacted },
        });
        if (input.live.isStored) {
            kept = true;
            await writeAgentSession(input.agentDir, recorded);
        }
        return recorded;
    };
    return {
        async *keep(events: AsyncIterable<TurnEvent>) {
            for await (const event of events) {
                const compacted =
                    event.type === 'tool-result' && event.toolName === compactionToolName;
                if (compacted || !kept) {
                    await record('interrupted', compacted);
                }
                yield event;
            }
        },
        record,
    };
}

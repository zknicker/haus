import { planRulesDelivery } from '@haus/agent-prompt';
import type { readAgentContext } from './agent-context.ts';
import { attestComposedDrain } from './composed-drain.ts';
import { joinBlocks, planMemoryDelivery } from './instructions.ts';
import type { RunTurnInput } from './run-turn.ts';
import type { HarnessId, RuntimeSession } from './runtime-driver.ts';
import {
    type AgentSessionRecord,
    type AssignedSession,
    readAgentSession,
    resolveTurnSession,
} from './session-file.ts';
import { standingContext } from './standing-context.ts';
import { composeTaskOpening } from './task-opening.ts';
import { composeTurnInput, sessionKindOf } from './turn-input.ts';
import { turnSession } from './turn-session.ts';
import { unknownToolCalls } from './unknown-tool-calls.ts';
import { postsOwnText } from './written-text.ts';

export async function beginTurn(
    input: RunTurnInput & {
        assigned: AssignedSession;
        bootstrapFingerprint: string;
        context: Awaited<ReturnType<typeof readAgentContext>>;
        harness: HarnessId;
        live: RuntimeSession;
        previous: AgentSessionRecord | null;
        takesOver: boolean;
    }
) {
    const { context, harness, live, previous, start, takesOver } = input;
    const resolved = resolveTurnSession(await readAgentSession(input.agentDir), input.assigned);
    const session = {
        ...resolved,
        memoryCharacters: takesOver
            ? (previous?.memoryCharacters ?? null)
            : resolved.memoryCharacters,
    };
    const goesOn = live.isResume || takesOver;
    const memory = planMemoryDelivery({
        content: context.memory,
        isResume: live.isResume,
        receipt: session.deliveredMemoryDigest,
    });
    const rules = planRulesDelivery({
        files: context.rules,
        isResume: live.isResume,
        receipts: session.deliveredRuleDigests,
    });
    const { keep, record } = turnSession({
        agentDir: input.agentDir,
        bootstrapFingerprint: input.bootstrapFingerprint,
        live,
        memory,
        rules,
        session,
    });
    if (input.signal.aborted) {
        await live.detach();
        await record('interrupted', false);
        return null;
    }
    const unknown = unknownToolCalls(input.runtimeDir);
    const turnInput = composeTurnInput(
        start,
        {
            isColdStart: !goesOn,
            postsOwnText: postsOwnText(harness, context.policy),
            resumesInterruptedTurn:
                goesOn && previous?.interruptedTurn === true && start.turnCut === undefined,
            sessionGeneration: session.generation,
            sessionKind: sessionKindOf(context.policy),
        },
        await unknown.read()
    );
    await attestComposedDrain(input, turnInput.drained);
    const opening = goesOn ? null : await composeTaskOpening({ ...input, policy: context.policy });
    const turn = await live.startTurn({
        context: standingContext({ current: context, isResume: live.isResume, memory, rules }),
        prompt: joinBlocks([opening, turnInput.turnContent, context.skillNotice?.text]),
        signal: input.signal,
    });
    await record('interrupted', false);
    await unknown.clear();
    return { keep, memory, notice: turnInput.notice, record, session, turn };
}

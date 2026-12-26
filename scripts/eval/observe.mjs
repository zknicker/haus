import { settleEvalCleanup } from '../agent-tests/cleanup-chats.mjs';
import { createAgentTestKit } from '../agent-tests/kit.mjs';
import { runMemoryFeedback } from '../agent-tests/memory-feedback.mjs';
import { recordTools } from './journal.mjs';
import { parallel } from './parallel.mjs';
import { workflow } from './workflows.mjs';

export function classify(error) {
    const message = String(error);
    return /turn wedged|turn did not settle|no turn started|started no turn|^Error: Model failed/u.test(
        message
    )
        ? { failure: message }
        : { blocked: message };
}

function captainsNeeded(scenario) {
    if (scenario === 'handoff') {
        return 3;
    }
    return scenario.startsWith('relay') ? 2 : 1;
}

export async function observe(harness, slot) {
    const started = Date.now();
    const kit = createAgentTestKit(harness, { scenarioName: slot.scenario });
    const trial = { ...slot, id: crypto.randomUUID(), tools: [], facts: { writes: [] } };
    const ctx = { ...trial, kit, usage: new Map() };
    try {
        if (slot.scenario === 'parallel') {
            await parallel(ctx);
            trial.captain = ctx.parent.agentId;
            trial.model = ctx.model;
        } else {
            const requests = Array.from({ length: captainsNeeded(slot.scenario) }, () => ({
                kind: slot.scenario.startsWith('initiative') ? 'shop' : 'worker',
            }));
            ctx.agents = await kit.provision(requests);
            const [captain] = ctx.agents;
            trial.captain = captain.id;
            trial.model = [
                captain.effectiveRuntimeId,
                captain.effectiveModelId,
                captain.desiredReasoningEffort ?? 'default',
            ].join('/');
            ctx.turn = async (trigger) => {
                const known = new Set(
                    (await kit.turns.listTurns(captain.id)).map((row) => row.runId)
                );
                await trigger();
                const turn = await kit.settleTurn(captain.id, { known, startWithin: 60000 });
                if (turn.status !== 'completed' || turn.failureKind) {
                    throw new Error('Model failed ' + (turn.failureKind ?? turn.status));
                }
                await recordTools(ctx, captain.id, turn);
                return turn;
            };
            ctx.ask = (text) => ctx.turn(() => harness.send(ctx.chatId, text));
            if (slot.scenario.startsWith('memory')) {
                await runMemoryFeedback(slot.scenario === 'memory' ? 'implicit' : 'control', ctx);
            } else {
                await workflow(ctx);
            }
        }
    } catch (error) {
        Object.assign(trial, classify(error));
    }
    const transcript = kit.transcript();
    trial.messages = transcript.messages;
    trial.turns = transcript.turns;
    trial.tokens =
        ctx.usage.size && [...ctx.usage.values()].every(Number.isFinite)
            ? [...ctx.usage.values()].reduce((a, b) => a + b, 0)
            : null;
    trial.childSessions = trial.facts.tasks?.length ?? null;
    trial.firstReplySeconds = trial.facts.firstReplySeconds ?? null;
    trial.seconds = (Date.now() - started) / 1000;
    try {
        if (!(await settleEvalCleanup(kit.cleanup()))) {
            throw new Error('Chat cleanup timed out');
        }
    } catch (error) {
        trial.cleanup = String(error);
    }
    try {
        const retired = await kit.retire();
        if (retired.failures.length) {
            trial.cleanup = 'Failed to retire agents';
        }
    } catch (error) {
        trial.cleanup = String(error);
    }
    return trial;
}

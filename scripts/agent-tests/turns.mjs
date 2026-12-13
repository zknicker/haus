import { sleep } from '../eval-harness.mjs';

const startPollMs = 1000;
const settlePollMs = 2000;
const turnWindow = 20;

export function createTurnObserver({ serverId, trpc }) {
    const capabilities = { deliveries: null, turns: null };

    async function listTurns(agentId, limit = turnWindow) {
        if (capabilities.turns !== false) {
            try {
                const rows = await trpc('agent.turns', { agentId, limit, serverId });
                capabilities.turns = true;
                return rows.map((row) => normalizeTurn(agentId, row));
            } catch (error) {
                if (!isMissingProcedure(error)) {
                    throw error;
                }
                capabilities.turns = false;
            }
        }
        const entries = await trpc('agent.activity', { agentId, limit, serverId });
        return entries.map((entry) => normalizeActivity(agentId, entry));
    }

    async function listDeliveries(agentId, limit = 50) {
        if (capabilities.deliveries === false) {
            return null;
        }
        try {
            const rows = await trpc('agent.deliveries', { agentId, limit, serverId });
            capabilities.deliveries = true;
            return rows;
        } catch (error) {
            if (!isMissingProcedure(error)) {
                throw error;
            }
            capabilities.deliveries = false;
            return null;
        }
    }

    function deliveryState(agentId) {
        return trpc('agent.deliveryState', { agentId, serverId });
    }

    async function settleTurn(
        agentId,
        { known: before, onPhase, settleWithin = 600_000, startWithin = 15_000 } = {}
    ) {
        const known = before ?? new Set((await listTurns(agentId)).map((turn) => turn.runId));
        await waitUntilRunning(agentId, known, startWithin);
        return observeCompletion(agentId, known, onPhase, settleWithin);
    }
    async function waitUntilRunning(agentId, known, startWithin) {
        const startDeadline = Date.now() + startWithin;
        let lastState = null;
        let started = false;

        while (Date.now() < startDeadline) {
            const [state, rows] = await Promise.all([deliveryState(agentId), listTurns(agentId)]);
            lastState = state;
            if (rows.some((turn) => !known.has(turn.runId)) || state.running) {
                started = true;
                break;
            }
            if (state.stopped) {
                throw new Error(`no turn started: Agent ${agentId} is stopped.`);
            }
            await sleep(startPollMs);
        }
        if (!started) {
            throw new Error(
                `no turn started: Agent ${agentId} began no turn within ${asSeconds(startWithin)}s (${describeState(lastState)}).`
            );
        }
    }
    async function observeCompletion(agentId, known, onPhase, settleWithin) {
        let lastState = null;
        onPhase?.('turn active');

        const activeSince = Date.now();
        const settleDeadline = activeSince + settleWithin;
        let newest = null;
        let lastHeartbeat = activeSince;
        let pendingIdleSince = null;
        const runIds = [];
        let firstStartedAt = null;
        while (Date.now() < settleDeadline) {
            const [state, rows] = await Promise.all([deliveryState(agentId), listTurns(agentId)]);
            lastState = state;
            const fresh = rows.filter((turn) => !known.has(turn.runId));
            for (const turn of fresh) {
                if (!runIds.includes(turn.runId)) {
                    runIds.push(turn.runId);
                }
            }
            firstStartedAt = earliestStart(firstStartedAt, fresh);
            newest = fresh[0] ?? newest;
            if (newest && !state.running) {
                if (state.pending === 0) {
                    return { ...newest, firstStartedAt, runIds, observed: fresh };
                }
                pendingIdleSince ??= Date.now();
                if (Date.now() - pendingIdleSince >= 20_000) {
                    return { ...newest, firstStartedAt, pendingAtSettle: state.pending, runIds };
                }
            } else {
                pendingIdleSince = null;
            }
            if (Date.now() - lastHeartbeat >= 30_000) {
                lastHeartbeat = Date.now();
                onPhase?.(`working · ${asSeconds(Date.now() - activeSince)}s`);
            }
            await sleep(settlePollMs);
        }
        const stillRunning = lastState?.running === true;
        throw new Error(
            stillRunning
                ? `turn wedged: Agent ${agentId} was still mid-turn after ${asSeconds(settleWithin)}s (${describeState(lastState)}, new turns ${runIds.length}). Terminal — do not retry while the turn may still be active.`
                : `turn did not settle: Agent ${agentId} recorded no settled turn within ${asSeconds(settleWithin)}s (${describeState(lastState)}, new turns ${runIds.length}).`
        );
    }

    return {
        capabilities: () => ({ ...capabilities }),
        deliveryState,
        listDeliveries,
        listTurns,
        settleTurn,
    };
}

function earliestStart(current, turns) {
    return turns.reduce(
        (earliest, turn) =>
            earliest === null || Date.parse(turn.startedAt) < Date.parse(earliest)
                ? turn.startedAt
                : earliest,
        current
    );
}

function normalizeTurn(agentId, row) {
    return {
        agentId: row.agentId ?? agentId,
        endedAt: row.endedAt,
        totalTokens: row.totalTokens,
        failureKind: row.failureKind ?? null,
        messageCount: row.messageCount ?? 0,
        outputProduced: row.outputProduced ?? (row.messageCount ?? 0) > 0,
        runId: row.runId,
        source: 'turns',
        startedAt: row.startedAt,
        status: row.status,
        summary: row.summary ?? '',
    };
}

function normalizeActivity(agentId, entry) {
    return {
        agentId,
        endedAt: entry.endedAt,
        failureKind: null,
        messageCount: entry.messageCount ?? 0,
        outputProduced: (entry.messageCount ?? 0) > 0,
        runId: entry.runId,
        source: 'activity',
        startedAt: entry.startedAt,
        status: entry.status,
        summary: entry.summary ?? '',
    };
}

export function isMissingProcedure(error) {
    return /no\s+\\?"(?:query|mutation|subscription)\\?"-procedure on path/iu.test(String(error));
}

function describeState(state) {
    if (!state) {
        return 'delivery state unknown';
    }
    return `pending=${state.pending}, running=${state.running}, stopped=${state.stopped}`;
}

function asSeconds(ms) {
    return Math.round(ms / 1000);
}

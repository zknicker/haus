import { describe, expect, test } from 'bun:test';
import { deniedError, unroutedPathError } from './test-support.mjs';
import { createTurnObserver, isMissingProcedure } from './turns.mjs';
describe('turn observability fallback', () => {
    test('only an unrouted tRPC path counts as a missing capability', () => {
        expect(isMissingProcedure(unroutedPathError('agent.turns'))).toBe(true);
        expect(isMissingProcedure(deniedError('agent.turns'))).toBe(false);
        expect(isMissingProcedure(new Error('agent.turns failed (404): {"error":{}}'))).toBe(false);
        expect(isMissingProcedure(new Error('agent.turns failed (500): boom'))).toBe(false);
    });

    test('an unrouted agent.turns falls back to agent.activity', async () => {
        const observer = createTurnObserver({
            serverId: 'srv_1',
            trpc: (path) => {
                if (path === 'agent.turns') {
                    throw unroutedPathError(path);
                }
                return Promise.resolve([{ messageCount: 2, runId: 'run_1', status: 'completed' }]);
            },
        });
        const turns = await observer.listTurns('agt_1');
        expect(turns[0]).toMatchObject({ outputProduced: true, source: 'activity' });
        expect(observer.capabilities().turns).toBe(false);
    });

    test('a denial fails the scenario instead of disabling the capability', async () => {
        const observer = createTurnObserver({
            serverId: 'srv_1',
            trpc: (path) => {
                throw deniedError(path);
            },
        });
        await expect(observer.listTurns('agt_1')).rejects.toThrow(/No Agent exists/u);
        await expect(observer.listDeliveries('agt_1')).rejects.toThrow(/No Agent exists/u);
        expect(observer.capabilities()).toEqual({ deliveries: null, turns: null });
    });

    test('an unrouted agent.deliveries reads as no delivery ledger', async () => {
        const observer = createTurnObserver({
            serverId: 'srv_1',
            trpc: (path) => {
                throw unroutedPathError(path);
            },
        });
        expect(await observer.listDeliveries('agt_1')).toBeNull();
        expect(observer.capabilities().deliveries).toBe(false);
    });
});

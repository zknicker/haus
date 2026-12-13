import { expect, test } from 'bun:test';
import { rollbackComputer } from './update.ts';

test('a rollback reports its restore and restart phases in order', async () => {
    const order: string[] = [];
    await rollbackComputer({
        onPhase: (phase) => {
            order.push(phase);
        },
        restart: async () => {
            order.push('restart');
        },
        rollback: async () => {
            order.push('rollback');
        },
    });
    expect(order).toEqual(['restoring', 'rollback', 'restarting', 'restart']);
});

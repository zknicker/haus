import { expect, test } from 'bun:test';
import { canRunAgentActions, disabledAgentActions } from './agent-actions-model.ts';

test('only Owners and Admins reach the menu, Stop needs a running turn, and a pending mutation locks it all', () => {
    expect((['owner', 'admin', 'member'] as const).map(canRunAgentActions)).toEqual([
        true,
        true,
        false,
    ]);
    expect(disabledAgentActions({ isPending: false, isRunning: true })).toEqual([]);
    expect(disabledAgentActions({ isPending: false, isRunning: false })).toEqual(['stop']);
    expect(disabledAgentActions({ isPending: true, isRunning: true })).toEqual([
        'stop',
        'restart',
        'fresh-session',
        'full-reset',
        'delete',
    ]);
});

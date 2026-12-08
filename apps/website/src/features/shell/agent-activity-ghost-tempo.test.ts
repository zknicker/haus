import { expect, test } from 'bun:test';
import { resolveAgentActivityGhostTempo } from './agent-activity-ghost-tempo.ts';

test('the mark quickens only while a settled Server has an Agent working', () => {
    expect([null, 'unsettled', 'quiet', 'working'].map(resolveAgentActivityGhostTempo)).toEqual([
        'calm',
        'calm',
        'calm',
        'lively',
    ]);
});

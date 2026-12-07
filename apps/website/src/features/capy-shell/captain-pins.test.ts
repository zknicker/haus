import { expect, test } from 'bun:test';
import { applyPin } from '../../hooks/members/use-agent-pins.ts';
import { splitCaptainsByPin } from './captain-pins.ts';

const captains = ['agt_a', 'agt_b', 'agt_c'];

test('every Captain is pinned until its pins load or while nothing is unpinned', () => {
    expect(splitCaptainsByPin(captains, null)).toEqual({ pinned: captains, unpinned: [] });
    expect(splitCaptainsByPin(captains, [])).toEqual({ pinned: captains, unpinned: [] });
});

test('unpinned Captains leave the grid for rows, keeping sidebar order', () => {
    expect(splitCaptainsByPin(captains, ['agt_c', 'agt_a'])).toEqual({
        pinned: ['agt_b'],
        unpinned: ['agt_a', 'agt_c'],
    });
});

test('with everything unpinned there is no grid, and an unpin of a gone Captain is ignored', () => {
    expect(splitCaptainsByPin(captains, [...captains, 'agt_gone'])).toEqual({
        pinned: [],
        unpinned: captains,
    });
});

test('the optimistic pin edit adds or drops one id', () => {
    const none = { unpinnedAgentIds: [] };
    const unpinned = applyPin(none, 'agt_b', false);
    expect(unpinned).toEqual({ unpinnedAgentIds: ['agt_b'] });
    expect(applyPin(unpinned, 'agt_b', false)).toEqual({ unpinnedAgentIds: ['agt_b'] });
    expect(applyPin(unpinned, 'agt_b', true)).toEqual(none);
});

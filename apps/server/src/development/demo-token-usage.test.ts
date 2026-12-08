import { describe, expect, it } from 'bun:test';
import { demoTokenUsage } from './demo-token-usage.ts';

const serverId = 'srv_test';
const agents = [
    { id: 'agt_blippy', modelId: 'gpt-5.6-sol', weight: 1 },
    { id: 'agt_tiny', modelId: 'gpt-5.6-terra', weight: 0.55 },
];

describe('demoTokenUsage', () => {
    const now = new Date('2026-08-25T12:00:00.000Z');
    const rows = demoTokenUsage(serverId, now, agents);

    it('covers the longest range the dashboard offers, for every Agent', () => {
        const dates = new Set(rows.map((row) => row.date));
        expect(dates.size).toBe(90);
        expect(rows).toHaveLength(180);
        expect(dates.has('2026-08-25')).toBe(true);
        expect(dates.has('2026-05-28')).toBe(true);
    });

    it('follows the usage contract: input includes cached input, total is input plus output', () => {
        const broken = rows.filter(
            (row) =>
                row.cacheReadTokens + row.cacheWriteTokens > row.inputTokens ||
                row.totalTokens !== row.inputTokens + row.outputTokens ||
                row.turnCount < 1
        );
        expect(broken).toEqual([]);
    });
});

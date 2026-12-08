import { expect, test } from 'bun:test';
import {
    type IdleCompactionSnapshot,
    idleCompactionDueAt,
    idleCompactionMinTokens,
    idleCompactionVerdict,
    ONE_HOUR_CACHE_MS,
} from './idle-compaction.ts';

const snapshot: IdleCompactionSnapshot = {
    activityAt: 1_000_000,
    cacheTtlMs: ONE_HOUR_CACHE_MS,
    contextTokens: 400_000,
    minTokens: 200_000,
    nearUsageLimit: false,
};

test('the token threshold is max(100K, CLAUDE_CODE_IDLE_COMPACT_MIN_TOKENS ?? 200K)', () => {
    expect(idleCompactionMinTokens({})).toBe(200_000);
    expect(idleCompactionMinTokens({ CLAUDE_CODE_IDLE_COMPACT_MIN_TOKENS: '500000' })).toBe(
        500_000
    );
    expect(idleCompactionMinTokens({ CLAUDE_CODE_IDLE_COMPACT_MIN_TOKENS: '1' })).toBe(100_000);
    expect(idleCompactionMinTokens({ CLAUDE_CODE_IDLE_COMPACT_MIN_TOKENS: 'lots' })).toBe(200_000);
    expect(idleCompactionMinTokens({ CLAUDE_CODE_IDLE_COMPACT_MIN_TOKENS: '' })).toBe(200_000);
});

test('an armed compaction runs up to exactly a minute late, and a session that lost its process is newer activity', () => {
    const dueAt = idleCompactionDueAt(snapshot) ?? 0;
    const verdict = (now: number, current: IdleCompactionSnapshot | null = snapshot) =>
        idleCompactionVerdict({ armed: snapshot, busy: false, current, dueAt, now });

    expect([dueAt + 60_000, dueAt + 60_001].map((now) => verdict(now))).toEqual([
        'compact',
        'late',
    ]);
    expect(verdict(dueAt, null)).toBe('newer-activity');
});

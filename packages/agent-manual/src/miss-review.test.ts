import { expect, test } from 'bun:test';
import { type ManualLookupRecord, unresolvedManualLookups } from './miss-review.ts';

const record = (operation: 'get' | 'search', lookup: string) =>
    ({
        agent: 'agt_forge',
        at: '2026-10-01T12:00:00Z',
        intent: 'Find tools for checking MerchBase sales.',
        lookup,
        operation,
        reason: 'The owner asked for yesterday’s sales.',
    }) satisfies ManualLookupRecord;

test('miss review keeps only lookups the current corpus still cannot answer', () => {
    const records = [
        record('search', 'schedule a follow up'),
        record('search', 'upload a file'),
        record('get', 'reminders'),
        record('get', 'merchbase'),
        record('search', 'merchbase sales tools'),
    ];

    expect(unresolvedManualLookups(records).map(({ lookup }) => lookup)).toEqual([
        'merchbase',
        'merchbase sales tools',
    ]);
});

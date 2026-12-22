import { expect, test } from 'bun:test';
import { queryClientDefaultOptions, queryPolicy } from './query-policy.ts';

test('both tRPC clients share a default staleTime floor', () => {
    expect(queryClientDefaultOptions.queries.staleTime).toBeGreaterThanOrEqual(30_000);
});

test('browser reconnect leaves Server reads to the socket reconnect', () => {
    expect(queryClientDefaultOptions.queries.refetchOnReconnect).toBe(false);
});

test('every preset goes stale', () => {
    for (const [name, preset] of Object.entries(queryPolicy)) {
        expect(Number.isFinite(preset.staleTime), `queryPolicy.${name} never goes stale`).toBe(
            true
        );
    }
});

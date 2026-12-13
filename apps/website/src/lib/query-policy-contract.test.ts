import { describe, expect, test } from 'bun:test';
import { readAppSourceFiles } from '../test-support/source-files.ts';
import { queryClientDefaultOptions, queryPolicy } from './query-policy.ts';

const defaultFloorAllowlist: Record<string, string> = {
    'hooks/servers/use-accept-invitation.ts':
        'invitation preview answers "is this token good right now"; mount refetch is correctness',
};

const infiniteStaleTimeAllowlist: Record<string, string> = {
    'features/activation-preview/activation-preview-server.tsx':
        'isolated preview client answering from fixtures; no Server behind it',
    'hooks/artifacts/use-artifact-text.ts':
        'artifact revisions are immutable; the key names the revision, and a revision change is a new key',
    'hooks/servers/attachment-image.ts':
        'attachment bytes never change under an id, and a local preview decodes the composer File it is keyed to',
    'hooks/servers/chat-message-entities.ts':
        'chat.message entities: the one changing family, kept fresh only by targeted invalidation and transcript list reseeding (bulk list recovery), never by staleness',
    'hooks/servers/use-message-routing.ts':
        'routing is immutable once the message and its inbox recipients commit',
    'hooks/servers/use-preload-chat.ts':
        'chat.engagements warm-up: volatile state its own stream re-reads on (re)start',
};

describe('query policy contract', () => {
    const files = readAppSourceFiles();

    test('both tRPC clients share a default staleTime floor', () => {
        expect(queryClientDefaultOptions.queries.staleTime).toBeGreaterThanOrEqual(30_000);
    });

    test('browser reconnect leaves Server reads to the socket reconnect', () => {
        expect(queryClientDefaultOptions.queries.refetchOnReconnect).toBe(false);
    });

    test('refetchOnMount: false stays inside query-policy.ts', () => {
        const offenders = files
            .filter((file) => file.path !== 'lib/query-policy.ts')
            .filter((file) => /refetchOnMount:\s*false/.test(file.content))
            .map((file) => file.path);
        expect(offenders).toEqual([]);
    });

    test('every useQuery caller declares a policy or is an allowlisted floor rider', () => {
        const offenders = files
            .filter((file) =>
                /\.useQuery\(|\.useInfiniteQuery\(|useSuspenseQuery\(/.test(file.content)
            )
            .filter((file) => !/queryPolicy\.|staleTime/.test(file.content))
            .filter((file) => !(file.path in defaultFloorAllowlist))
            .map((file) => file.path);
        expect(offenders).toEqual([]);
    });

    test('the default-floor allowlist stays honest', () => {
        const byPath = new Map(files.map((file) => [file.path, file.content]));
        for (const path of Object.keys(defaultFloorAllowlist)) {
            const content = byPath.get(path);
            expect(content, `${path} is allowlisted but no longer exists`).toBeDefined();
            expect(
                content && /queryPolicy\.|staleTime/.test(content),
                `${path} now declares a policy; remove its allowlist entry`
            ).toBe(false);
        }
    });
});

describe('staleness contract', () => {
    const files = readAppSourceFiles();

    test('no preset opts a read out of staleness', () => {
        for (const [name, preset] of Object.entries(queryPolicy)) {
            expect(Number.isFinite(preset.staleTime), `queryPolicy.${name} never stales`).toBe(
                true
            );
        }
    });

    test('only allowlisted files set an infinite staleTime', () => {
        const offenders = files
            .filter((file) =>
                /staleTime:\s*(Number\.POSITIVE_INFINITY|Infinity|'static')/.test(file.content)
            )
            .filter((file) => !(file.path in infiniteStaleTimeAllowlist))
            .map((file) => file.path);
        expect(offenders).toEqual([]);
    });

    test('the infinite staleTime allowlist stays honest', () => {
        const byPath = new Map(files.map((file) => [file.path, file.content]));
        for (const path of Object.keys(infiniteStaleTimeAllowlist)) {
            expect(
                byPath.get(path),
                `${path} is allowlisted but no longer sets an infinite staleTime`
            ).toMatch(/staleTime:\s*(Number\.POSITIVE_INFINITY|Infinity|'static')/);
        }
    });

    test('no read refers to the removed pushed preset', () => {
        expect(
            files.filter((file) => /pushedSnapshot/.test(file.content)).map((f) => f.path)
        ).toEqual([]);
    });
});

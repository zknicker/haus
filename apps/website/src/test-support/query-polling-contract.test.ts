import { describe, expect, test } from 'bun:test';
import { readAppSourceFiles, type SourceFile } from './source-files.ts';

const refetchIntervalAllowlist: Record<string, string> = {
    'features/computers/computer-login-view.tsx':
        'Computer login status, 1 s only once approved, until the Computer finishes attaching',
    'features/mentions/use-amazon-product.ts':
        'Amazon product retry, only while the preview is open after bounded retries gave up',
    'features/updates/use-haus-update.ts':
        'Desktop release check every 10 min; releases are published outside Haus Server',
    'hooks/pull-requests/use-pull-request.ts':
        'pull request mergeability, every 2 s and at most 5 times while GitHub works it out; GitHub sends no event when it finishes',
    'hooks/updates/use-website-update.ts':
        'website build check every 60 s; deployments have no durable event',
};

const intervalAllowlist: Record<string, { kind: 'clock' | 'dev' | 'poll'; reason: string }> = {
    'components/time/relative-time.tsx': { kind: 'clock', reason: 'relative timestamps' },
    'features/chats/working-log.tsx': { kind: 'clock', reason: 'live turn elapsed time' },
    'features/dev-tools/render-log.ts': {
        kind: 'dev',
        reason: 'dev-build render log flushes its counts to the console once per second',
    },
    'features/members/agent-profile/agent-activity-log.tsx': {
        kind: 'clock',
        reason: 'activity log elapsed time',
    },
    'features/turn-trace/use-turn-trace-now.ts': { kind: 'clock', reason: 'turn trace clock' },
};

const timerFetchAllowlist: Record<string, string> = {
    'lib/app-auth.tsx':
        'one-shot session refresh 25 s before expiry; each successful refresh schedules the next short session once',
    'features/servers/chat/use-composition-draft.ts':
        'one-shot 150 ms debounce of the composition draft publish',
    'features/updates/use-haus-update-run.ts':
        'deadlines and step waits inside a human-pressed update run',
    'hooks/realtime/use-artifact-update-stream.ts':
        'leading and trailing 300 ms throttle of Files listing refreshes during an Agent push burst; a window with no event closes for good',
    'hooks/servers/use-chat-message-navigation.ts': 'one-shot jump highlight removal',
    'hooks/servers/use-chat-read.ts': 'one-shot settle after a read receipt lands',
    'lib/idle-reads.ts': 'one idle warm pass, bounded to 2 concurrent reads',
    'lib/start-reconciliation.ts':
        'one-shot settle window (50 ms, capped at 250 ms) after a burst of stream starts: each read fetched before the latest start refetches once, reads fetched after are skipped',
};

const frameFetchAllowlist: Record<string, string> = {
    'lib/targeted-read-coalescer.ts':
        'one-shot per-frame coalescing of realtime invalidations: a burst of events refetches each key once',
};

const keylessInvalidationAllowlist: Record<string, string> = {
    'features/shell/use-tab-menu-bar.ts': 'the human pressed Reload in the desktop Tab menu',
    'lib/query-cache-handoff.ts':
        "refetchType 'none': marks a handed-off cache stale without fetching anything",
};

const focusRefetchAllowlist: Record<string, string> = {
    'hooks/github/use-github-install-candidates.ts':
        'returning to the GitHub page finds an install made on GitHub; GitHub tells no Haus Server about an installation none has linked',
    'hooks/updates/use-website-update.ts':
        'returning to Haus rechecks the deployed build (a static file, not a Server read)',
};

const fetchPattern =
    /\b(fetch|refetch|invalidate|invalidateQueries|mutate|mutateAsync)\(|\.query\(/;

describe('query polling contract', () => {
    const files = readAppSourceFiles();

    test('refetchInterval polls only in allowlisted files', () => {
        expectOnlyAllowlisted(
            matching(files, /\brefetchInterval\s*:/),
            refetchIntervalAllowlist,
            'polls with refetchInterval'
        );
    });

    test('refetchIntervalInBackground is never on', () => {
        expect(paths(matching(files, /refetchIntervalInBackground/))).toEqual([]);
    });

    test('setInterval runs only in allowlisted files, and clocks never fetch', () => {
        expectOnlyAllowlisted(
            matching(files, /\bsetInterval\(/),
            intervalAllowlist,
            'runs a setInterval'
        );
        const fetchingClocks = files.filter(
            (file) =>
                intervalAllowlist[file.path]?.kind === 'clock' && fetchPattern.test(file.content)
        );
        expect(
            paths(fetchingClocks),
            'A clock or dev interval never fetches. Move the fetch to an event, or make the entry a `poll` with a reason.'
        ).toEqual([]);
    });

    test('timers beside fetches are allowlisted one-shots', () => {
        expectOnlyAllowlisted(
            files.filter(
                (file) => /\bsetTimeout\(/.test(file.content) && fetchPattern.test(file.content)
            ),
            timerFetchAllowlist,
            'schedules a setTimeout in a file that fetches, invalidates, or mutates'
        );
    });

    test('animation frames beside fetches are allowlisted coalescing windows', () => {
        expectOnlyAllowlisted(
            files.filter(
                (file) =>
                    /\brequestAnimationFrame\(/.test(file.content) &&
                    fetchPattern.test(file.content)
            ),
            frameFetchAllowlist,
            'schedules an animation frame in a file that fetches or invalidates'
        );
    });

    test('invalidation and reset always name what they touch', () => {
        const offenders = files.filter((file) =>
            callArguments(file.content, /\.(invalidateQueries|resetQueries)\(/g).some(
                (args) => !/\b(queryKey|predicate)\b/.test(args)
            )
        );
        const rootUtils = matching(files, /\butils\.(invalidate|reset|refetch)\(/);
        expectOnlyAllowlisted(
            [...offenders, ...rootUtils],
            keylessInvalidationAllowlist,
            'invalidates or resets every query (no queryKey, predicate, or procedure)'
        );
    });

    test('no App code calls refetchQueries', () => {
        expect(
            paths(matching(files, /\.refetchQueries\(/)),
            'refetchQueries refetches regardless of staleness. Invalidate the exact key and let observers refetch, or recover through a stream start (lib/start-reconciliation.ts).'
        ).toEqual([]);
    });

    test('focus and reconnect refetch stay off outside the policy', () => {
        expectOnlyAllowlisted(
            matching(files, /\brefetchOn(WindowFocus|Reconnect)\s*:(?!\s*false\b)/).filter(
                (file) => file.path !== 'lib/query-policy.ts'
            ),
            focusRefetchAllowlist,
            'turns on refetchOnWindowFocus or refetchOnReconnect'
        );
    });

    test('every allowlist entry still names a real exception', () => {
        const byPath = new Map(files.map((file) => [file.path, file.content]));
        const stillNeeded: [Record<string, unknown>, RegExp][] = [
            [refetchIntervalAllowlist, /\brefetchInterval\s*:/],
            [intervalAllowlist, /\bsetInterval\(/],
            [timerFetchAllowlist, /\bsetTimeout\(/],
            [frameFetchAllowlist, /\brequestAnimationFrame\(/],
            [focusRefetchAllowlist, /\brefetchOn(WindowFocus|Reconnect)\s*:(?!\s*false\b)/],
            [
                keylessInvalidationAllowlist,
                /\.(invalidateQueries|resetQueries)\(|utils\.invalidate\(/,
            ],
        ];
        for (const [allowlist, pattern] of stillNeeded) {
            for (const path of Object.keys(allowlist)) {
                const content = byPath.get(path);
                expect(
                    content !== undefined && pattern.test(content),
                    `${path} is allowlisted for ${pattern} but no longer matches; remove its entry`
                ).toBe(true);
            }
        }
    });
});

function matching(files: SourceFile[], pattern: RegExp) {
    return files.filter((file) => pattern.test(file.content));
}

function paths(files: SourceFile[]) {
    return [...new Set(files.map((file) => file.path))].sort();
}

function expectOnlyAllowlisted(found: SourceFile[], allowlist: object, what: string) {
    const offenders = paths(found).filter((path) => !(path in allowlist));
    expect(
        offenders,
        [
            `New code ${what}:`,
            ...offenders.map((path) => `  ${path}`),
            'An idle App must stay silent. Replace the poll or broad refetch with a Server event',
            '(docs/api/realtime.md) or an exact-key invalidation. If no event can exist, add an',
            'allowlist entry in apps/website/src/lib/query-polling-contract.test.ts with its reason.',
        ].join('\n')
    ).toEqual([]);
}

function callArguments(content: string, callee: RegExp) {
    const found: string[] = [];
    for (const match of content.matchAll(callee)) {
        const start = (match.index ?? 0) + match[0].length;
        let depth = 1;
        let end = start;
        while (end < content.length && depth > 0) {
            const char = content[end];
            depth += char === '(' ? 1 : char === ')' ? -1 : 0;
            end += 1;
        }
        found.push(content.slice(start, end - 1));
    }
    return found;
}

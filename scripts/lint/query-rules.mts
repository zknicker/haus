const policy = {
    'apps/website/src/features/activation-preview/activation-preview-server.tsx':
        'isolated preview client answering from fixtures; no Server behind it',
    'apps/website/src/hooks/artifacts/use-artifact-text.ts':
        'artifact revisions are immutable; the key names the revision, and a revision change is a new key',
    'apps/website/src/hooks/servers/attachment-image.ts':
        'attachment bytes never change under an id, and a local preview decodes the composer File it is keyed to',
    'apps/website/src/hooks/servers/chat-message-entities.ts':
        'chat.message entities: the one changing family, kept fresh only by targeted invalidation and transcript list reseeding (bulk list recovery), never by staleness',
    'apps/website/src/hooks/servers/use-accept-invitation.ts':
        'invitation preview answers "is this token good right now"; mount refetch is correctness',
    'apps/website/src/hooks/servers/use-message-routing.ts':
        'routing is immutable once the message and its inbox recipients commit',
    'apps/website/src/hooks/servers/use-preload-chat.ts':
        'chat.engagements warm-up: volatile state its own stream re-reads on (re)start',
    'apps/website/src/lib/query-policy.ts': 'defines the presets',
};

const polling = {
    'apps/website/src/features/computers/computer-login-view.tsx':
        'Computer login status, 1 s only once approved, until the Computer finishes attaching',
    'apps/website/src/features/mentions/use-amazon-product.ts':
        'Amazon product retry, only while the preview is open after bounded retries gave up',
    'apps/website/src/features/updates/use-haus-update.ts':
        'Desktop release check every 10 min; releases are published outside Haus Server',
    'apps/website/src/hooks/github/use-github-install-candidates.ts':
        'the person installs the App on github.com; GitHub tells Haus nothing until it is linked, so coming back is the only signal',
    'apps/website/src/hooks/pull-requests/use-pull-request.ts':
        'GitHub works out mergeability after it answers and sends no event; a few rechecks, only while it says unknown',
    'apps/website/src/hooks/updates/use-website-update.ts':
        'website build check every 60 s; deployments have no durable event',
    'apps/website/src/lib/query-policy.ts': 'sets focus refetch for the whole App',
};

const broadRefetch = {
    'apps/website/src/features/shell/use-tab-menu-bar.ts':
        'the human pressed Reload in the desktop Tab menu',
    'apps/website/src/lib/query-cache-handoff.ts':
        "refetchType 'none': marks a handed-off cache stale without fetching anything",
};

const timers = {
    'apps/website/src/components/time/relative-time.tsx': 'relative timestamps',
    'apps/website/src/features/chats/working-log.tsx': 'live turn elapsed time',
    'apps/website/src/features/dev-tools/render-log.ts':
        'dev-build render log flushes its counts to the console once per second',
    'apps/website/src/features/members/agent-profile/agent-activity-log.tsx':
        'activity log elapsed time',
    'apps/website/src/features/turn-trace/use-turn-trace-now.ts': 'turn trace clock',
    'apps/website/src/features/updates/use-haus-update-run.ts':
        'deadlines and step waits inside a human-pressed update run',
    'apps/website/src/hooks/realtime/use-artifact-update-stream.ts':
        'leading and trailing 300 ms throttle of Files listing refreshes during an Agent push burst; a window with no event closes for good',
    'apps/website/src/hooks/servers/use-chat-read.ts': 'one-shot settle after a read receipt lands',
    'apps/website/src/lib/app-auth.tsx':
        'one-shot session refresh 25 s before expiry, or every 5 s while the Server cannot be reached; each answer schedules the next once',
    'apps/website/src/lib/start-reconciliation.ts':
        'one-shot settle window (50 ms, capped at 250 ms) after a burst of stream starts: each read fetched before the latest start refetches once, reads fetched after are skipped',
    'apps/website/src/lib/targeted-read-coalescer.ts':
        'one-shot per-frame coalescing of realtime invalidations: a burst of events refetches each key once',
};

export const queryRules = {
    'haus/query-broad-refetch': ['error', { allow: broadRefetch }],
    'haus/query-policy': ['error', { allow: policy }],
    'haus/query-polling': ['error', { allow: polling }],
    'haus/timer-fetch': ['error', { allow: timers }],
} as const;

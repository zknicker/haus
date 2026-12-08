const timerModules = {
    'apps/website/src/components/time/relative-time.tsx': 'clock: re-renders relative timestamps',
    'apps/website/src/features/chats/working-log.tsx': 'clock: live turn elapsed time',
    'apps/website/src/features/dev-tools/render-log.ts':
        'dev-build render log flushes its counts to the console once per second',
    'apps/website/src/features/members/agent-profile/agent-activity-log.tsx':
        'clock: activity log elapsed time',
    'apps/website/src/features/turn-trace/use-turn-trace-now.ts': 'clock: turn trace elapsed time',
    'apps/website/src/hooks/time/use-second-clock.ts':
        'clock: wakes just after each whole second for every seconds label',
    'apps/website/src/hooks/use-debounced-save.ts':
        'debounce: the one hook that delays a settings save',
    'apps/website/src/lib/settle-within.ts':
        'deadline: rejects an awaited operation that never settles',
    'apps/website/src/features/shell/theme-roofline/frame-loop.ts':
        'frame loop: throttled animation frames for the theme roofline',
    'apps/website/src/features/shell/halloween-sky-loop.ts':
        'frame loop: throttled animation frames for the Halloween sky',
    'apps/website/src/features/sleigh-ride/flight.ts':
        'frame loop: the sleigh ride animation and its departure delay',
    'apps/website/src/lib/app-auth.tsx':
        'one-shot session refresh 25 s before expiry; each successful refresh schedules the next short session once',
    'apps/website/src/features/servers/chat/use-composition-draft.ts':
        'one-shot 150 ms debounce of the composition draft publish',
    'apps/website/src/features/updates/use-haus-update-run.ts':
        'deadlines and step waits inside a human-pressed update run',
    'apps/website/src/hooks/realtime/use-artifact-update-stream.ts':
        'leading and trailing 300 ms throttle of Files listing refreshes during an Agent push burst; a window with no event closes for good',
    'apps/website/src/hooks/servers/use-chat-message-navigation.ts':
        'one-shot jump highlight removal',
    'apps/website/src/hooks/servers/use-chat-read.ts': 'one-shot settle after a read receipt lands',
    'apps/website/src/hooks/servers/use-idle-chat-warming.ts':
        'one idle warm pass, bounded to 2 concurrent reads',
    'apps/website/src/lib/start-reconciliation.ts':
        'one-shot settle window (50 ms, capped at 250 ms) after a burst of stream starts: each read fetched before the latest start refetches once',
    'apps/website/src/lib/targeted-read-coalescer.ts':
        'one-shot per-frame coalescing of realtime invalidations: a burst of events refetches each key once',
};

const queryPolicyExceptions = {
    defaultFloor: {
        'apps/website/src/hooks/servers/use-accept-invitation.ts':
            'invitation preview answers "is this token good right now"; mount refetch is correctness',
    },
    infiniteStaleTime: {
        'apps/website/src/features/activation-preview/activation-preview-server.tsx':
            'isolated preview client answering from fixtures; no Server behind it',
        'apps/website/src/hooks/artifacts/use-artifact-text.ts':
            'artifact revisions are immutable; the key names the revision, and a revision change is a new key',
        'apps/website/src/hooks/servers/attachment-image.ts':
            'attachment bytes never change under an id, and a local preview decodes the composer File it is keyed to',
        'apps/website/src/hooks/servers/chat-message-entities.ts':
            'chat.message entities: the one changing family, kept fresh only by targeted invalidation and transcript list reseeding, never by staleness',
        'apps/website/src/hooks/servers/use-message-routing.ts':
            'routing is immutable once the message and its inbox recipients commit',
        'apps/website/src/hooks/servers/use-preload-chat.ts':
            'chat.engagements warm-up: volatile state its own stream re-reads on (re)start',
    },
};

const queryPollingExceptions = {
    focusRefetch: {
        'apps/website/src/hooks/updates/use-website-update.ts':
            'returning to Haus rechecks the deployed build (a static file, not a Server read)',
    },
    keylessInvalidation: {
        'apps/website/src/features/shell/use-tab-menu-bar.ts':
            'the human pressed Reload in the desktop Tab menu',
        'apps/website/src/lib/query-cache-handoff.ts':
            "refetchType 'none': marks a handed-off cache stale without fetching anything",
    },
    refetchInterval: {
        'apps/website/src/features/computers/computer-login-view.tsx':
            'Computer login status, 1 s only once approved, until the Computer finishes attaching',
        'apps/website/src/features/mentions/use-amazon-product.ts':
            'Amazon product retry, only while the preview is open after bounded retries gave up',
        'apps/website/src/features/updates/use-haus-update.ts':
            'desktop release check every 10 min; releases are published outside Haus Server',
        'apps/website/src/hooks/updates/use-website-update.ts':
            'website build check every 60 s; deployments have no durable event',
    },
};

export const appContractOverrides = [
    {
        files: ['apps/**', 'packages/**'],
        rules: {
            'haus/agent-html-sandbox': 'error' as const,
            'haus/electron-boundary': 'error' as const,
            'haus/generic-module-names': 'error' as const,
            'haus/workspace-boundary': 'error' as const,
        },
    },
    {
        files: ['apps/website/src/**'],
        rules: {
            'haus/app-effects': 'error' as const,
            'haus/app-timers': ['error', { modules: timerModules }],
            'haus/query-policy': ['error', queryPolicyExceptions],
            'haus/query-polling': ['error', queryPollingExceptions],
            'haus/query-utils-deps': 'error' as const,
            'haus/theme-owned-classes': 'error' as const,
        },
    },
];

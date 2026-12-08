export const landminesRules = {
    'landmines-style/no-comments': ['error', { allow: ['WARNING'], publicApi: ['/packages/'] }],
} as const;

export const landminesOverrides = [
    {
        files: ['apps/website/e2e/**', 'apps/website/agent-e2e/**'],
        rules: { 'landmines-structure/test-file-names': 'off' as const },
    },
    {
        files: ['apps/server/test/**'],
        rules: { 'landmines-structure/colocated-tests': 'off' as const },
    },
];

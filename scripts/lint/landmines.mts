export const landminesRules = {
    'landmines-testing/no-fixed-sleep': 'error',
    'landmines-testing/no-flake-masking': 'error',
    'landmines-testing/no-unsignaled-poll': 'error',
    'landmines-testing/strict-msw': 'error',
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

const testFiles = ['**/*.test.*', '**/*.spec.*'];
const testSupport = [
    '**/*.test-support.*',
    '**/*.test-utils.*',
    '**/*.fixture.*',
    '**/test-support/**',
    '**/testing/**',
    'apps/server/test/**',
    'apps/website/e2e/**',
    'apps/website/agent-e2e/**',
];

export const landminesRules = {
    'landmines-style/no-comments': ['error', { allow: ['WARNING'], publicApi: ['/packages/'] }],
    'landmines-testing/no-fixed-sleep': 'off',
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
    {
        files: testFiles,
        rules: {
            'haus/no-call-only-assertion': 'error' as const,
            'haus/no-loose-assertion': 'error' as const,
        },
    },
    {
        files: testFiles,
        excludeFiles: ['**/*.browser.test.*'],
        rules: { 'haus/no-source-text-test': 'error' as const },
    },
    {
        files: [...testFiles, ...testSupport],
        rules: { 'haus/no-test-sleep': 'error' as const },
    },
];

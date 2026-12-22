import { queryPolling } from './query-polling.mjs';
import { testRule } from './rule-tester.mjs';

testRule('query-polling', queryPolling, {
    valid: [
        'const a = { refetchOnReconnect: false, refetchOnWindowFocus: false };',
        {
            code: 'const a = { refetchInterval: 60_000 };',
            filename: '/repo/a.ts',
            options: [{ allow: { 'a.ts': 'deployments send no event' } }],
        },
    ],
    invalid: [
        { code: 'const a = { refetchInterval: 60_000 };', errors: [{ messageId: 'poll' }] },
        {
            code: 'const a = { refetchIntervalInBackground: true };',
            errors: [{ messageId: 'poll' }],
        },
        {
            code: 'const a = { refetchOnWindowFocus: true };',
            errors: [{ messageId: 'returnRefetch' }],
        },
        {
            code: "const a = { refetchOnReconnect: 'always' };",
            errors: [{ messageId: 'returnRefetch' }],
        },
    ],
});

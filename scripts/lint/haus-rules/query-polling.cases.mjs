import { queryPolling } from './query-polling.mjs';
import { testRule } from './rule-tester.mjs';

const hookFile = 'apps/website/src/hooks/updates/use-website-update.ts';
const policyFile = 'apps/website/src/lib/query-policy.ts';
const reason = { [hookFile]: 'deployments have no durable event' };

testRule('query-polling', queryPolling, {
    valid: [
        { code: 'useQuery({ queryKey, queryFn, refetchInterval: 60_000 });', filename: 'x.ts' },
        {
            code: 'useQuery({ queryKey, queryFn, refetchInterval: 60_000 });',
            filename: hookFile,
            options: [{ refetchInterval: reason }],
        },
        { code: 'useQuery({ queryKey, queryFn, refetchInterval: false });', filename: hookFile },
        { code: 'const o = { refetchIntervalInBackground: false };', filename: hookFile },
        { code: "queryClient.invalidateQueries({ queryKey: ['chat'] });", filename: hookFile },
        { code: 'queryClient.invalidateQueries({ predicate: isStale });', filename: hookFile },
        { code: 'queryClient.invalidateQueries(filters);', filename: hookFile },
        {
            code: 'const utils = hausTrpc.useUtils();\nvoid utils.chat.list.invalidate();',
            filename: hookFile,
        },
        {
            code: 'const o = { refetchOnWindowFocus: false, refetchOnReconnect: false };',
            filename: hookFile,
        },
        { code: 'const o = { refetchOnWindowFocus: refetchesOnFocus };', filename: policyFile },
        {
            code: 'const o = { refetchOnWindowFocus: true };',
            filename: hookFile,
            options: [{ focusRefetch: reason }],
        },
        {
            code: 'queryClient.invalidateQueries();',
            filename: hookFile,
            options: [{ keylessInvalidation: reason }],
        },
        {
            code: 'queryClient.refetchQueries();',
            filename: 'apps/website/src/hooks/updates/use-website-update.test.ts',
        },
    ],
    invalid: [
        {
            code: 'useQuery({ queryKey, queryFn, refetchInterval: 1000 });',
            filename: hookFile,
            errors: [{ messageId: 'refetchInterval' }],
        },
        {
            code: 'useQuery({ queryKey, queryFn, refetchIntervalInBackground: true });',
            filename: hookFile,
            options: [{ refetchInterval: reason }],
            errors: [{ messageId: 'staleAllowance' }, { messageId: 'refetchIntervalInBackground' }],
        },
        {
            code: 'queryClient.invalidateQueries();',
            filename: hookFile,
            errors: [{ messageId: 'keylessInvalidation' }],
        },
        {
            code: "queryClient.resetQueries({ type: 'active' });",
            filename: hookFile,
            errors: [{ messageId: 'keylessInvalidation' }],
        },
        {
            code: 'const trpcUtils = hausTrpc.useUtils();\nvoid trpcUtils.invalidate();',
            filename: hookFile,
            errors: [{ messageId: 'keylessInvalidation' }],
        },
        {
            code: 'function reload(utils) { void utils.refetch(); }',
            filename: hookFile,
            errors: [{ messageId: 'keylessInvalidation' }],
        },
        {
            code: "void queryClient.refetchQueries({ queryKey: ['chat'] });",
            filename: hookFile,
            errors: [{ messageId: 'refetchQueries' }],
        },
        {
            code: 'const o = { refetchOnWindowFocus: true };',
            filename: hookFile,
            errors: [{ messageId: 'focusRefetch' }],
        },
        {
            code: "const o = { refetchOnReconnect: 'always' };",
            filename: hookFile,
            errors: [{ messageId: 'focusRefetch' }],
        },
        {
            code: "queryClient.invalidateQueries({ queryKey: ['chat'] });",
            filename: hookFile,
            options: [{ keylessInvalidation: reason }],
            errors: [{ messageId: 'staleAllowance', data: { list: 'keylessInvalidation' } }],
        },
    ],
});

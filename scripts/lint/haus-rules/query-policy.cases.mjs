import { queryPolicy } from './query-policy.mjs';
import { testRule } from './rule-tester.mjs';

const filename = 'apps/website/src/hooks/use-a.ts';
const allow = { [filename]: 'a file revision never changes' };

testRule('query-policy', queryPolicy, {
    valid: [
        'const a = trpc.a.useQuery(input, { ...queryPolicy.syncedSnapshot, enabled });',
        'const a = trpc.a.useQuery(input, queryPolicy.syncedSnapshot);',
        'const a = useQuery({ queryKey, queryFn, staleTime: 60_000 });',
        'const a = useQuery({ ...messageQuery(id), enabled });',
        "const a = trpc.a.useQuery(input, { ...queryPolicy.syncedSnapshot, refetchOnMount: 'always' });",
        {
            code: 'const a = { staleTime: Infinity };',
            filename: `/${filename}`,
            options: [{ allow }],
        },
    ],
    invalid: [
        { code: 'const a = trpc.a.useQuery(input);', errors: [{ messageId: 'missingPolicy' }] },
        {
            code: 'const a = trpc.a.useInfiniteQuery(input, { enabled });',
            errors: [{ messageId: 'missingPolicy' }],
        },
        {
            code: 'const a = { staleTime: Number.POSITIVE_INFINITY };',
            errors: [{ messageId: 'neverStale' }],
        },
        { code: "const a = { staleTime: 'static' };", errors: [{ messageId: 'neverStale' }] },
        { code: 'const a = { refetchOnMount: false };', errors: [{ messageId: 'mountRefetch' }] },
        {
            code: 'const a = 1;',
            filename: `/${filename}`,
            options: [{ allow }],
            errors: [{ messageId: 'staleAllowance' }],
        },
    ],
});

import { queryResultSpread } from './query-result-spread.mjs';
import { testRule } from './rule-tester.mjs';

testRule(
    'query-result-spread',
    queryResultSpread,
    {
        valid: [
            'function useA() { const query = trpc.a.useQuery(); return { data: query.data }; }',
            'function useA() { const { data, error } = useQuery(options); return { data, error }; }',
            'function useA() { const mutation = trpc.a.useMutation(); return { ...mutation, run }; }',
            'function useA() { return trpc.a.useQuery(input, { ...queryPolicy.syncedSnapshot, select }); }',
            'const query = useQuery(options); function b(query) { return { ...query }; }',
        ],
        invalid: [
            {
                code: 'function useA() { const query = trpc.a.list.useQuery(input); return { ...query, extra }; }',
                errors: [{ messageId: 'spread' }],
            },
            {
                code: 'function useA() { return { ...useInfiniteQuery(options) }; }',
                errors: [{ messageId: 'spread' }],
            },
            {
                code: 'function useA() { const { data, ...rest } = useSuspenseQuery(options); return rest; }',
                errors: [{ messageId: 'spread' }],
            },
            {
                code: 'function A() { const query = useQuery(options); return <List {...query} />; }',
                errors: [{ messageId: 'spread' }],
            },
        ],
    },
    'tsx'
);

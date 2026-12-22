import { queryBroadRefetch } from './query-broad-refetch.mjs';
import { testRule } from './rule-tester.mjs';

testRule('query-broad-refetch', queryBroadRefetch, {
    valid: [
        'queryClient.invalidateQueries({ exact: true, queryKey });',
        'queryClient.resetQueries({ predicate: onServer });',
        'utils.task.list.invalidate({ serverId });',
        {
            code: 'queryClient.invalidateQueries();',
            filename: '/repo/a.ts',
            options: [{ allow: { 'a.ts': 'the human pressed Reload' } }],
        },
    ],
    invalid: [
        { code: 'queryClient.invalidateQueries();', errors: [{ messageId: 'everyQuery' }] },
        {
            code: "queryClient.resetQueries({ type: 'active' });",
            errors: [{ messageId: 'everyQuery' }],
        },
        { code: 'utils.invalidate();', errors: [{ messageId: 'everyQuery' }] },
        {
            code: 'queryClient.refetchQueries({ queryKey });',
            errors: [{ messageId: 'refetchQueries' }],
        },
    ],
});

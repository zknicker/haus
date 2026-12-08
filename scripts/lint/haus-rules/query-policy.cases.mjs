import { queryPolicy } from './query-policy.mjs';
import { testRule } from './rule-tester.mjs';

const hookFile = 'apps/website/src/hooks/servers/use-computers.ts';
const policyFile = 'apps/website/src/lib/query-policy.ts';
const defaultFloor = { [hookFile]: 'mount refetch is correctness' };
const infiniteStaleTime = { [hookFile]: 'revisions are immutable' };

testRule('query-policy', queryPolicy, {
    valid: [
        {
            code: 'hausTrpc.computer.list.useQuery({ serverId }, queryPolicy.syncedSnapshot);',
            filename: hookFile,
        },
        {
            code: 'hausTrpc.computer.list.useQuery({ serverId }, { ...queryPolicy.syncedSnapshot, enabled });',
            filename: hookFile,
        },
        {
            code: 'hausTrpc.advent.calendar.useQuery(input, { gcTime: day, staleTime: day });',
            filename: hookFile,
        },
        {
            code: "useQuery({ queryKey: ['build'], queryFn, staleTime: 60_000 });",
            filename: hookFile,
        },
        {
            code: 'hausTrpc.computer.list.useQuery({ serverId });',
            filename: hookFile,
            options: [{ defaultFloor }],
        },
        {
            code: 'hausTrpc.computer.list.useQuery({ serverId });',
            filename: 'apps/website/src/hooks/servers/use-computers.test.ts',
        },
        { code: 'const volatileState = { refetchOnMount: false };', filename: policyFile },
        { code: 'const options = { refetchOnMount: true };', filename: hookFile },
        {
            code: 'useQuery({ queryKey, queryFn, staleTime: Number.POSITIVE_INFINITY });',
            filename: hookFile,
            options: [{ infiniteStaleTime }],
        },
        { code: 'const preset = { staleTime: 30_000 };', filename: policyFile },
        {
            code: 'const options = { ...queryPolicy.computerSnapshot, enabled };\nhausTrpc.agent.files.useQuery(input, options);',
            filename: hookFile,
        },
        {
            code: 'useQuery({ ...chatMessageQueryOptions(client, input), enabled });',
            filename: hookFile,
        },
        {
            code: 'useQuery({ ...(hosted ? hostedQuery(source) : localQuery(source)), enabled });',
            filename: hookFile,
        },
    ],
    invalid: [
        {
            code: 'hausTrpc.computer.list.useQuery({ serverId });',
            filename: hookFile,
            errors: [{ messageId: 'missingPolicy' }],
        },
        {
            code: 'hausTrpc.computer.list.useQuery({ serverId }, { enabled });',
            filename: hookFile,
            errors: [{ messageId: 'missingPolicy' }],
        },
        {
            code: 'const options = { enabled };\nhausTrpc.agent.files.useQuery(input, options);',
            filename: hookFile,
            errors: [{ messageId: 'missingPolicy' }],
        },
        {
            code: 'hausTrpc.task.list.useQuery(crewTaskListInput(serverId), { select });',
            filename: hookFile,
            errors: [{ messageId: 'missingPolicy' }],
        },
        {
            code: "useSuspenseQuery({ queryKey: ['x'], queryFn });",
            filename: hookFile,
            errors: [{ messageId: 'missingPolicy' }],
        },
        {
            code: 'hausTrpc.chat.list.useInfiniteQuery(input, { getNextPageParam });',
            filename: hookFile,
            errors: [{ messageId: 'missingPolicy' }],
        },
        {
            code: 'const options = { ...queryPolicy.syncedSnapshot, refetchOnMount: false };',
            filename: hookFile,
            errors: [{ messageId: 'refetchOnMount' }],
        },
        {
            code: 'useQuery({ queryKey, queryFn, staleTime: Infinity });',
            filename: hookFile,
            errors: [{ messageId: 'infiniteStaleTime' }],
        },
        {
            code: "useQuery({ queryKey, queryFn, staleTime: 'static' });",
            filename: hookFile,
            errors: [{ messageId: 'infiniteStaleTime' }],
        },
        {
            code: 'const preset = { staleTime: Number.POSITIVE_INFINITY };',
            filename: policyFile,
            errors: [{ messageId: 'infiniteStaleTime' }],
        },
        {
            code: 'hausTrpc.computer.list.useQuery({ serverId }, queryPolicy.syncedSnapshot);',
            filename: hookFile,
            options: [{ defaultFloor }],
            errors: [{ messageId: 'staleDefaultFloor' }],
        },
        {
            code: 'useQuery({ queryKey, queryFn, staleTime: 30_000 });',
            filename: hookFile,
            options: [{ infiniteStaleTime }],
            errors: [{ messageId: 'staleInfiniteStaleTime' }],
        },
    ],
});

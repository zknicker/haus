import { queryUtilsDeps } from './query-utils-deps.mjs';
import { testRule } from './rule-tester.mjs';

const utils = 'const utils = hausTrpc.useUtils();\n';

testRule('query-utils-deps', queryUtilsDeps, {
    valid: [
        `${utils}useEffect(() => utils.chat.list.invalidate(), [utils]);`,
        `${utils}const refresh = useCallback(() => utils.chat.list.invalidate({ id }), [utils, id]);`,
        `${utils}useMemo(() => utils.chat.list.getData(), [utils, chat.id]);`,
        'const utils = makeUtils();\nuseEffect(() => {}, [utils.chat.list]);',
        `${utils}useEffect(() => {}, []);`,
    ],
    invalid: [
        {
            code: `${utils}useEffect(() => utils.chat.list.invalidate(), [utils.chat.list]);`,
            errors: [{ messageId: 'proxyPath', data: { path: 'utils.chat.list', root: 'utils' } }],
        },
        {
            code: 'const trpcUtils = useUtils();\nReact.useCallback(() => trpcUtils.agent.invalidate(), [trpcUtils.agent, id]);',
            errors: [
                { messageId: 'proxyPath', data: { path: 'trpcUtils.agent', root: 'trpcUtils' } },
            ],
        },
        {
            code: `${utils}useImperativeHandle(ref, () => ({}), [utils.chat, utils.agent.get]);`,
            errors: [
                { messageId: 'proxyPath', data: { path: 'utils.chat', root: 'utils' } },
                { messageId: 'proxyPath', data: { path: 'utils.agent.get', root: 'utils' } },
            ],
        },
    ],
});

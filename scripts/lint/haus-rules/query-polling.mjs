import { allowance, allowanceSchema, staleAllowance } from './allowance.mjs';
import { keyName } from './query-ast.mjs';

const polls = new Set(['refetchInterval', 'refetchIntervalInBackground']);
const returns = new Set(['refetchOnReconnect', 'refetchOnWindowFocus']);

export const queryPolling = {
    meta: {
        type: 'problem',
        schema: allowanceSchema,
        messages: {
            poll: 'An idle App stays silent. Replace the poll with a Server event, or allow this file if no event can exist.',
            returnRefetch:
                'The realtime socket already recovers reads after focus or reconnect. Leave this off.',
            staleAllowance,
        },
    },
    create(context) {
        const { report, reportStale } = allowance(context);
        return {
            Property(node) {
                const name = keyName(node);
                if (polls.has(name)) {
                    report({ messageId: 'poll', node });
                }
                if (returns.has(name) && node.value.value !== false) {
                    report({ messageId: 'returnRefetch', node });
                }
            },
            'Program:exit': reportStale,
        };
    },
};

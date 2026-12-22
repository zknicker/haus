import { allowance, allowanceSchema, staleAllowance } from './allowance.mjs';
import { calleeName } from './query-ast.mjs';

const keyed = new Set(['invalidateQueries', 'resetQueries']);
const rootUtils = new Set(['invalidate', 'refetch', 'reset']);

export const queryBroadRefetch = {
    meta: {
        type: 'problem',
        schema: allowanceSchema,
        messages: {
            everyQuery:
                'This touches every query in the App. Pass a queryKey or predicate, or name the procedure.',
            refetchQueries:
                'refetchQueries ignores staleness. Invalidate the exact key and let its observers refetch.',
            staleAllowance,
        },
    },
    create(context) {
        const { report, reportStale } = allowance(context);
        return {
            CallExpression(node) {
                if (node.callee.type !== 'MemberExpression') {
                    return;
                }
                const name = calleeName(node);
                if (name === 'refetchQueries') {
                    report({ messageId: 'refetchQueries', node });
                }
                const unkeyed =
                    keyed.has(name) &&
                    !node.arguments.some((argument) =>
                        /\b(?:queryKey|predicate)\b/u.test(context.sourceCode.getText(argument))
                    );
                if (unkeyed || (node.callee.object.name === 'utils' && rootUtils.has(name))) {
                    report({ messageId: 'everyQuery', node });
                }
            },
            'Program:exit': reportStale,
        };
    },
};

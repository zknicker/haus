import { allowance, allowanceSchema, staleAllowance } from './allowance.mjs';
import { calleeName, keyName } from './query-ast.mjs';

const queryHook = /^use(?:Suspense)?(?:Infinite)?Query$/u;
const neverStale = /^(?:Number\.POSITIVE_INFINITY|Infinity|'static')$/u;

export const queryPolicy = {
    meta: {
        type: 'problem',
        schema: allowanceSchema,
        messages: {
            missingPolicy:
                'This file reads Server data without saying how long it stays fresh. Spread a queryPolicy preset from lib/query-policy.ts.',
            mountRefetch:
                'Only lib/query-policy.ts turns refetchOnMount off. Use one of its presets.',
            neverStale:
                'Data that never goes stale misses changes made while the App was away. Use a queryPolicy preset, or allow this file if the data cannot change.',
            staleAllowance,
        },
    },
    create(context) {
        const { report, reportStale } = allowance(context);
        const queries = [];
        let hasPolicy = false;
        return {
            CallExpression(node) {
                if (
                    queryHook.test(calleeName(node) ?? '') &&
                    !node.arguments.some(takesBuiltOptions)
                ) {
                    queries.push(node);
                }
            },
            MemberExpression(node) {
                hasPolicy ||= node.object.name === 'queryPolicy';
            },
            Property(node) {
                const name = keyName(node);
                hasPolicy ||= name === 'staleTime';
                if (
                    name === 'staleTime' &&
                    neverStale.test(context.sourceCode.getText(node.value))
                ) {
                    report({ messageId: 'neverStale', node });
                }
                if (name === 'refetchOnMount' && node.value.value === false) {
                    report({ messageId: 'mountRefetch', node });
                }
            },
            'Program:exit'(program) {
                if (!hasPolicy) {
                    for (const node of queries) {
                        report({ messageId: 'missingPolicy', node });
                    }
                }
                reportStale(program);
            },
        };
    },
};

function takesBuiltOptions(argument) {
    return (
        argument.type === 'ObjectExpression' &&
        argument.properties.some((property) => property.type === 'SpreadElement')
    );
}

import { allowance, allowanceSchema, staleAllowance } from './allowance.mjs';
import { calleeName } from './query-ast.mjs';

const fetches = new Set([
    'fetch',
    'invalidate',
    'invalidateQueries',
    'mutate',
    'mutateAsync',
    'refetch',
]);
const oneShots = new Set(['requestAnimationFrame', 'setTimeout']);

export const timerFetch = {
    meta: {
        type: 'problem',
        schema: allowanceSchema,
        messages: {
            interval:
                'An idle App stays silent. Use a Server event, or allow this file if it only moves a clock.',
            intervalFetch:
                'A file with an interval never fetches. Move the fetch to a Server event.',
            timer: 'A timer beside a fetch is usually a poll. Use a Server event, or allow this file if it fires once.',
            staleAllowance,
        },
    },
    create(context) {
        const { report, reportStale } = allowance(context);
        const intervals = [];
        const timers = [];
        let doesFetch = false;
        return {
            CallExpression(node) {
                const name = calleeName(node);
                doesFetch ||=
                    fetches.has(name) ||
                    (name === 'query' && node.callee.type === 'MemberExpression');
                if (name === 'setInterval') {
                    intervals.push(node);
                }
                if (oneShots.has(name)) {
                    timers.push(node);
                }
            },
            'Program:exit'(program) {
                for (const node of intervals) {
                    report({ messageId: 'interval', node });
                    if (doesFetch) {
                        context.report({ messageId: 'intervalFetch', node });
                    }
                }
                if (doesFetch) {
                    for (const node of timers) {
                        report({ messageId: 'timer', node });
                    }
                }
                reportStale(program);
            },
        };
    },
};

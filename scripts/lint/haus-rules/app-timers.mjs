import {
    calleeName,
    countMapSchema,
    isAppProductPath,
    listedEntry,
    reasonMapSchema,
    repoPath,
    reportCounted,
    staleCountMessage,
} from './rule-scope.mjs';

const timers = new Set(['requestAnimationFrame', 'setInterval', 'setTimeout']);
const timerHosts = new Set(['globalThis', 'self', 'window']);
const fetchCalls = new Set([
    'fetch',
    'invalidate',
    'invalidateQueries',
    'mutate',
    'mutateAsync',
    'query',
    'refetch',
]);

export const appTimers = {
    meta: {
        type: 'problem',
        schema: [
            {
                type: 'object',
                properties: { allow: countMapSchema, modules: reasonMapSchema },
                additionalProperties: false,
            },
        ],
        messages: {
            timer: '{{name}} in App product code waits on time instead of a signal. Await the operation, react to the event that causes the change, or use a hook that owns the timer. A module whose job is time (a clock, a debounce, a frame loop) goes in haus/app-timers `modules` in scripts/lint/app-contracts.mts with its reason.',
            intervalFetch:
                'A setInterval never shares a module with a fetch, refetch, invalidation, or mutation. Poll with `refetchInterval` (haus/query-polling) or move the read to a Server event (docs/api/realtime.md).',
            staleModule:
                'This file is listed in haus/app-timers `modules` but no longer schedules a timer; remove its entry.',
            staleCount: staleCountMessage,
        },
    },
    create(context) {
        const path = repoPath(context);
        if (!isAppProductPath(path)) {
            return {};
        }
        const options = context.options[0] ?? {};
        const listed = listedEntry(path, options.modules) !== undefined;
        const violations = [];
        const intervals = [];
        let timerCount = 0;
        let fetches = false;
        return {
            CallExpression(node) {
                const name = timerName(node.callee);
                if (name) {
                    timerCount += 1;
                    if (name === 'setInterval') {
                        intervals.push(node);
                    }
                    if (!listed) {
                        violations.push({ data: { name }, messageId: 'timer', node });
                    }
                    return;
                }
                fetches ||= fetchCalls.has(calleeName(node.callee));
            },
            'Program:exit'(program) {
                if (fetches) {
                    for (const node of intervals) {
                        violations.push({ messageId: 'intervalFetch', node });
                    }
                }
                if (listed && timerCount === 0) {
                    context.report({ messageId: 'staleModule', node: program });
                }
                reportCounted(context, program, violations, options.allow);
            },
        };
    },
};

function timerName(callee) {
    if (callee.type === 'Identifier') {
        return timers.has(callee.name) ? callee.name : null;
    }
    const hosted =
        callee.type === 'MemberExpression' &&
        !callee.computed &&
        callee.object.type === 'Identifier' &&
        timerHosts.has(callee.object.name);
    return hosted && timers.has(callee.property.name) ? callee.property.name : null;
}

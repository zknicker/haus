import {
    calleeName,
    isAppProductPath,
    listedEntry,
    propertyKey,
    reasonMapSchema,
    repoPath,
} from './rule-scope.mjs';

const policyHome = /(?:^|\/)apps\/website\/src\/lib\/query-policy\.ts$/u;
const cacheResets = new Set(['invalidateQueries', 'resetQueries']);
const rootUtilsCalls = new Set(['invalidate', 'refetch', 'reset']);
const focusRefetch = new Set(['refetchOnReconnect', 'refetchOnWindowFocus']);
const allowlists = ['focusRefetch', 'keylessInvalidation', 'refetchInterval'];

export const queryPolling = {
    meta: {
        type: 'problem',
        schema: [
            {
                type: 'object',
                properties: Object.fromEntries(allowlists.map((name) => [name, reasonMapSchema])),
                additionalProperties: false,
            },
        ],
        messages: {
            refetchInterval:
                'An idle App stays silent: replace this poll with a Server event (docs/api/realtime.md). A read no event can cover goes in haus/query-polling `refetchInterval` in scripts/lint/app-contracts.mts with its reason.',
            refetchIntervalInBackground:
                'A hidden App never polls. Remove `refetchIntervalInBackground`.',
            keylessInvalidation:
                'This invalidates or resets every query. Name the exact `queryKey`, a `predicate`, or the tRPC procedure. A human-pressed reload goes in haus/query-polling `keylessInvalidation` with its reason.',
            refetchQueries:
                '`refetchQueries` refetches regardless of staleness. Invalidate the exact key and let observers refetch, or recover through a stream start (lib/start-reconciliation.ts).',
            focusRefetch:
                'Focus and reconnect refetch stay as lib/query-policy.ts sets them: each stream’s start reconciliation owns recovery. A non-Server read goes in haus/query-polling `focusRefetch` with its reason.',
            staleAllowance:
                'This file is listed in haus/query-polling `{{list}}` but no longer needs it; remove its entry.',
        },
    },
    create(context) {
        const path = repoPath(context);
        if (!isAppProductPath(path)) {
            return {};
        }
        const options = context.options[0] ?? {};
        const listed = Object.fromEntries(
            allowlists.map((name) => [name, listedEntry(path, options[name]) !== undefined])
        );
        const hits = Object.fromEntries(allowlists.map((name) => [name, 0]));
        const rootUtils = new Set(['utils']);
        const found = (list, node) => {
            hits[list] += 1;
            if (!listed[list]) {
                context.report({ messageId: list, node });
            }
        };
        return {
            VariableDeclarator(node) {
                if (
                    node.id.type === 'Identifier' &&
                    node.init?.type === 'CallExpression' &&
                    calleeName(node.init.callee) === 'useUtils'
                ) {
                    rootUtils.add(node.id.name);
                }
            },
            Property(node) {
                const key = propertyKey(node);
                if (key === 'refetchInterval' && !isLiteral(node.value, [false, 0])) {
                    found('refetchInterval', node);
                }
                if (key === 'refetchIntervalInBackground' && !isLiteral(node.value, [false])) {
                    context.report({ messageId: 'refetchIntervalInBackground', node });
                }
                if (
                    focusRefetch.has(key) &&
                    !isLiteral(node.value, [false]) &&
                    !policyHome.test(path)
                ) {
                    found('focusRefetch', node);
                }
            },
            CallExpression(node) {
                const name = calleeName(node.callee);
                if (name === 'refetchQueries') {
                    context.report({ messageId: 'refetchQueries', node });
                    return;
                }
                const keyless =
                    (cacheResets.has(name) && !namesQueries(node.arguments[0])) ||
                    (rootUtilsCalls.has(name) && isRootUtils(node.callee, rootUtils));
                if (keyless) {
                    found('keylessInvalidation', node);
                }
            },
            'Program:exit'(program) {
                for (const list of allowlists) {
                    if (listed[list] && hits[list] === 0) {
                        context.report({
                            data: { list },
                            messageId: 'staleAllowance',
                            node: program,
                        });
                    }
                }
            },
        };
    },
};

function namesQueries(filters) {
    if (!filters) {
        return false;
    }
    if (filters.type !== 'ObjectExpression') {
        return true;
    }
    return filters.properties.some((property) => {
        const key = propertyKey(property);
        return property.type === 'SpreadElement' || key === 'queryKey' || key === 'predicate';
    });
}

function isRootUtils(callee, rootUtils) {
    return (
        callee.type === 'MemberExpression' &&
        callee.object.type === 'Identifier' &&
        rootUtils.has(callee.object.name)
    );
}

function isLiteral(node, values) {
    return node.type === 'Literal' && values.includes(node.value);
}

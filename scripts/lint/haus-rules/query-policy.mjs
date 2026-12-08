import {
    calleeName,
    isAppProductPath,
    listedEntry,
    propertyKey,
    reasonMapSchema,
    repoPath,
} from './rule-scope.mjs';

const policyHome = /(?:^|\/)apps\/website\/src\/lib\/query-policy\.ts$/u;
const queryHooks = new Set([
    'useInfiniteQuery',
    'useQuery',
    'useSuspenseInfiniteQuery',
    'useSuspenseQuery',
]);

export const queryPolicy = {
    meta: {
        type: 'problem',
        schema: [
            {
                type: 'object',
                properties: { defaultFloor: reasonMapSchema, infiniteStaleTime: reasonMapSchema },
                additionalProperties: false,
            },
        ],
        messages: {
            refetchOnMount:
                '`refetchOnMount: false` lives only in the lib/query-policy.ts presets. Server events invalidate inactive queries without refetching them, so a query that remounts must be allowed to refetch. Spread a `queryPolicy` preset instead.',
            missingPolicy:
                'Declare this read’s freshness: spread a `queryPolicy` preset from lib/query-policy.ts into its options, or set `staleTime`. A read that should ride the 30 s default floor goes in haus/query-policy `defaultFloor` in scripts/lint/app-contracts.mts with its reason.',
            infiniteStaleTime:
                'A changing Server read never opts out of staleness: events notify and React Query owns recovery (specs/realtime-events.md, "Entity query policy"). Use a finite `queryPolicy` preset. A read that cannot change goes in haus/query-policy `infiniteStaleTime` with its reason.',
            staleDefaultFloor:
                'This file is listed in haus/query-policy `defaultFloor` but every read in it now declares a policy; remove its entry.',
            staleInfiniteStaleTime:
                'This file is listed in haus/query-policy `infiniteStaleTime` but no longer sets an infinite staleTime; remove its entry.',
        },
    },
    create(context) {
        const path = repoPath(context);
        if (!isAppProductPath(path)) {
            return {};
        }
        const options = context.options[0] ?? {};
        const floorRider = listedEntry(path, options.defaultFloor) !== undefined;
        const infiniteAllowed = listedEntry(path, options.infiniteStaleTime) !== undefined;
        const inPolicyHome = policyHome.test(path);
        const queryCalls = [];
        const declarations = new Map();
        let infinite = 0;
        return {
            VariableDeclarator(node) {
                if (node.id.type === 'Identifier' && node.init) {
                    declarations.set(node.id.name, node.init);
                }
            },
            Property(node) {
                const key = propertyKey(node);
                if (key === 'refetchOnMount' && isLiteral(node.value, false) && !inPolicyHome) {
                    context.report({ messageId: 'refetchOnMount', node });
                }
                if (key === 'staleTime' && isInfinite(node.value)) {
                    infinite += 1;
                    if (!infiniteAllowed) {
                        context.report({ messageId: 'infiniteStaleTime', node });
                    }
                }
            },
            CallExpression(node) {
                if (queryHooks.has(calleeName(node.callee))) {
                    queryCalls.push(node);
                }
            },
            'Program:exit'(program) {
                const unpoliced = queryCalls.filter(
                    (node) => !node.arguments.some((arg) => declaresPolicy(arg, declarations))
                );
                if (!floorRider) {
                    for (const node of unpoliced) {
                        context.report({ messageId: 'missingPolicy', node });
                    }
                }
                if (floorRider && unpoliced.length === 0) {
                    context.report({ messageId: 'staleDefaultFloor', node: program });
                }
                if (infiniteAllowed && infinite === 0) {
                    context.report({ messageId: 'staleInfiniteStaleTime', node: program });
                }
            },
        };
    },
};

function declaresPolicy(node, declarations, seen = new Set()) {
    if (isPolicyPreset(node)) {
        return true;
    }
    if (node.type === 'Identifier' && declarations.has(node.name) && !seen.has(node.name)) {
        seen.add(node.name);
        return declaresPolicy(declarations.get(node.name), declarations, seen);
    }
    if (node.type !== 'ObjectExpression') {
        return false;
    }
    return node.properties.some((property) => {
        if (property.type !== 'SpreadElement') {
            return propertyKey(property) === 'staleTime';
        }
        return spreadDeclaresPolicy(property.argument, declarations, seen);
    });
}

function spreadDeclaresPolicy(node, declarations, seen) {
    if (node.type === 'CallExpression') {
        return true;
    }
    if (node.type === 'ConditionalExpression') {
        return (
            spreadDeclaresPolicy(node.consequent, declarations, seen) &&
            spreadDeclaresPolicy(node.alternate, declarations, seen)
        );
    }
    return declaresPolicy(node, declarations, seen);
}

function isPolicyPreset(node) {
    return (
        node.type === 'MemberExpression' &&
        node.object.type === 'Identifier' &&
        node.object.name === 'queryPolicy'
    );
}

function isLiteral(node, value) {
    return node.type === 'Literal' && node.value === value;
}

function isInfinite(node) {
    if (node.type === 'Identifier') {
        return node.name === 'Infinity';
    }
    if (node.type === 'Literal') {
        return node.value === 'static' || node.value === Number.POSITIVE_INFINITY;
    }
    return (
        node.type === 'MemberExpression' &&
        node.object.type === 'Identifier' &&
        node.object.name === 'Number' &&
        !node.computed &&
        node.property.name === 'POSITIVE_INFINITY'
    );
}

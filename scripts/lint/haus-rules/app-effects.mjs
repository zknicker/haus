import {
    countMapSchema,
    isAppProductPath,
    repoPath,
    reportCounted,
    staleCountMessage,
} from './rule-scope.mjs';

const effectHooks = new Set(['useEffect', 'useInsertionEffect', 'useLayoutEffect']);
const effectOwners = /(?:^|\/)apps\/website\/src\/(?:hooks|components\/ui)\//u;

export const appEffects = {
    meta: {
        type: 'problem',
        schema: [
            {
                type: 'object',
                properties: { allow: countMapSchema },
                additionalProperties: false,
            },
        ],
        messages: {
            effect: '{{name}} runs only in a capability hook under apps/website/src/hooks (or a components/ui adapter that owns DOM lifecycle). Derive the value during render, do the work in the event handler, or move the synchronization into a hook in src/hooks/<capability>. See docs/internals/react.md.',
            staleCount: staleCountMessage,
        },
    },
    create(context) {
        const path = repoPath(context);
        if (!isAppProductPath(path) || effectOwners.test(path)) {
            return {};
        }
        const reactNames = new Map();
        const reactNamespaces = new Set();
        const violations = [];
        return {
            ImportDeclaration(node) {
                if (node.source.value !== 'react') {
                    return;
                }
                for (const specifier of node.specifiers) {
                    if (specifier.type !== 'ImportSpecifier') {
                        reactNamespaces.add(specifier.local.name);
                        continue;
                    }
                    const imported = specifier.imported.name ?? specifier.imported.value;
                    if (effectHooks.has(imported)) {
                        reactNames.set(specifier.local.name, imported);
                    }
                }
            },
            CallExpression(node) {
                const name = effectName(node.callee, reactNames, reactNamespaces);
                if (name) {
                    violations.push({ data: { name }, messageId: 'effect', node });
                }
            },
            'Program:exit'(program) {
                reportCounted(context, program, violations, context.options[0]?.allow);
            },
        };
    },
};

function effectName(callee, reactNames, reactNamespaces) {
    if (callee.type === 'Identifier') {
        return reactNames.get(callee.name) ?? null;
    }
    const member =
        callee.type === 'MemberExpression' &&
        !callee.computed &&
        callee.object.type === 'Identifier' &&
        reactNamespaces.has(callee.object.name);
    return member && effectHooks.has(callee.property.name) ? callee.property.name : null;
}

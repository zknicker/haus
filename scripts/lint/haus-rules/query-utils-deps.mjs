import { calleeName } from './rule-scope.mjs';

const depsIndex = new Map([
    ['useCallback', 1],
    ['useEffect', 1],
    ['useImperativeHandle', 2],
    ['useInsertionEffect', 1],
    ['useLayoutEffect', 1],
    ['useMemo', 1],
]);

export const queryUtilsDeps = {
    meta: {
        type: 'problem',
        messages: {
            proxyPath:
                '`{{path}}` is a tRPC utils proxy path: every property read builds a new object, so the hook reruns on every render. Depend on the stable `{{root}}` root and read `{{path}}` inside the callback.',
        },
    },
    create(context) {
        const utilsNames = new Set();
        return {
            VariableDeclarator(node) {
                if (
                    node.id.type === 'Identifier' &&
                    node.init?.type === 'CallExpression' &&
                    calleeName(node.init.callee) === 'useUtils'
                ) {
                    utilsNames.add(node.id.name);
                }
            },
            CallExpression(node) {
                const index = depsIndex.get(calleeName(node.callee));
                const deps = index === undefined ? null : node.arguments[index];
                if (deps?.type !== 'ArrayExpression') {
                    return;
                }
                for (const element of deps.elements) {
                    const root = memberRoot(element);
                    if (root && utilsNames.has(root.name)) {
                        context.report({
                            data: { path: context.sourceCode.getText(element), root: root.name },
                            messageId: 'proxyPath',
                            node: element,
                        });
                    }
                }
            },
        };
    },
};

function memberRoot(node) {
    let current = node;
    if (current?.type !== 'MemberExpression') {
        return null;
    }
    while (current.type === 'MemberExpression') {
        current = current.object;
    }
    return current.type === 'Identifier' ? current : null;
}

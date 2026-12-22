const queryHook = /^use(?:Suspense)?(?:Infinite)?Query$/u;

export const queryResultSpread = {
    meta: {
        type: 'problem',
        messages: {
            spread: 'Spreading a query result reads every field, so the component re-renders on every fetch. Name the fields you need.',
        },
    },
    create(context) {
        const isQueryResult = (node, scopeNode) => {
            if (node?.type === 'CallExpression') {
                const { callee } = node;
                const name =
                    callee.type === 'MemberExpression' ? callee.property.name : callee.name;
                return queryHook.test(name ?? '');
            }
            if (node?.type !== 'Identifier') {
                return false;
            }
            const definition = findVariable(context.sourceCode.getScope(scopeNode), node.name)
                ?.defs[0]?.node;
            return (
                definition?.type === 'VariableDeclarator' &&
                definition.id.type === 'Identifier' &&
                definition.init?.type === 'CallExpression' &&
                isQueryResult(definition.init, definition)
            );
        };
        const checkSpread = (node) => {
            if (isQueryResult(node.argument, node)) {
                context.report({ messageId: 'spread', node });
            }
        };
        return {
            JSXSpreadAttribute: checkSpread,
            SpreadElement: checkSpread,
            VariableDeclarator(node) {
                const rest =
                    node.id.type === 'ObjectPattern' &&
                    node.id.properties.find((property) => property.type === 'RestElement');
                if (rest && isQueryResult(node.init, node)) {
                    context.report({ messageId: 'spread', node: rest });
                }
            },
        };
    },
};

function findVariable(scope, name) {
    for (let current = scope; current; current = current.upper) {
        const variable = current.set.get(name);
        if (variable) {
            return variable;
        }
    }
    return undefined;
}

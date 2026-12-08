const readers = new Set(['readFileSync', 'readFile']);
const repoAnchors = new Set(['__dirname', '__filename']);
const sourceFile = /\.(?:[cm]?[jt]sx?|css|ya?ml|json|md|schema|swift|plist|html)$/u;
const fixture = /fixture/iu;
const functionTypes = new Set([
    'ArrowFunctionExpression',
    'FunctionExpression',
    'FunctionDeclaration',
]);

export const noSourceTextTest = {
    meta: {
        type: 'problem',
        schema: [],
        messages: {
            sourceText:
                'Source-text test: this reads repo source ({{path}}) to assert on its text, so it fails on harmless edits and passes when behavior breaks. Enforce a convention with a rule in scripts/lint/haus-rules, or test the behavior through the public API. Keep recorded inputs in a fixtures/ directory.',
        },
    },
    create(context) {
        const bindings = new Map();
        const reads = [];
        return {
            VariableDeclarator(node) {
                if (node.id.type === 'Identifier' && node.init) {
                    bindings.set(node.id.name, node.init);
                }
            },
            FunctionDeclaration(node) {
                if (node.id) {
                    bindings.set(node.id.name, node);
                }
            },
            CallExpression(node) {
                if (isRead(node.callee) && node.arguments[0]) {
                    reads.push(node);
                }
            },
            'Program:exit'() {
                for (const node of reads) {
                    const path = { anchored: false, fragments: [] };
                    walk(node.arguments[0], bindings, path, new Set());
                    const source = path.fragments.find((fragment) => sourceFile.test(fragment));
                    if (
                        path.anchored &&
                        source &&
                        !path.fragments.some((part) => fixture.test(part))
                    ) {
                        context.report({ data: { path: source }, messageId: 'sourceText', node });
                    }
                }
            },
        };
    },
};

function isRead(callee) {
    if (callee.type === 'Identifier') {
        return readers.has(callee.name);
    }
    if (callee.type !== 'MemberExpression' || callee.computed) {
        return false;
    }
    const { object, property } = callee;
    return (
        readers.has(property.name) ||
        (property.name === 'file' && object.type === 'Identifier' && object.name === 'Bun')
    );
}

function walk(node, bindings, path, seen) {
    if (!node || seen.has(node)) {
        return;
    }
    seen.add(node);
    const next = (child) => walk(child, bindings, path, seen);
    switch (node.type) {
        case 'Literal':
            if (typeof node.value === 'string') {
                path.fragments.push(node.value);
            }
            return;
        case 'TemplateLiteral':
            path.fragments.push(...node.quasis.map((quasi) => quasi.value.cooked ?? ''));
            node.expressions.forEach(next);
            return;
        case 'MetaProperty':
            path.anchored = true;
            return;
        case 'Identifier':
            if (repoAnchors.has(node.name)) {
                path.anchored = true;
            }
            next(bindings.get(node.name));
            return;
        case 'MemberExpression':
            next(node.object);
            return;
        case 'CallExpression':
            if (isProcessCwd(node.callee)) {
                path.anchored = true;
            }
            next(node.callee);
            node.arguments.forEach(next);
            return;
        case 'NewExpression':
            node.arguments.forEach(next);
            return;
        case 'BinaryExpression':
            next(node.left);
            next(node.right);
            return;
        case 'ConditionalExpression':
            next(node.consequent);
            next(node.alternate);
            return;
        case 'AwaitExpression':
            next(node.argument);
            return;
        default:
            if (functionTypes.has(node.type)) {
                returned(node.body).forEach(next);
            }
    }
}

function returned(body) {
    if (body.type !== 'BlockStatement') {
        return [body];
    }
    return body.body
        .filter((statement) => statement.type === 'ReturnStatement')
        .map(({ argument }) => argument);
}

function isProcessCwd(callee) {
    return (
        callee.type === 'MemberExpression' &&
        callee.object.type === 'Identifier' &&
        callee.object.name === 'process' &&
        callee.property.name === 'cwd'
    );
}

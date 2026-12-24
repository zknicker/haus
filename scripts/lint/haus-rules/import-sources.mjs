import { posix } from 'node:path';

const testFile = /\.(?:test|fixture)\.[cm]?[jt]sx?$|\/test-support\//u;
const appAlias = /^@\//u;

export function sourcePath(context) {
    return context.filename.replaceAll('\\', '/');
}

export function isTestFile(filename) {
    return testFile.test(filename);
}

export function resolveImport(filename, value) {
    if (appAlias.test(value) && filename.includes('apps/website/')) {
        const root = filename.slice(0, filename.indexOf('apps/website/'));
        return `${root}apps/website/src/${value.slice(2)}`;
    }
    return value.startsWith('.') ? posix.resolve(posix.dirname(filename), value) : value;
}

export function visitImports(filename, visit) {
    const check = (source, typeOnly) => {
        if (typeof source?.value === 'string') {
            visit({ node: source, path: resolveImport(filename, source.value), typeOnly });
        }
    };
    const checkDeclaration = (node) => check(node.source, isTypeOnly(node));
    return {
        ImportDeclaration: checkDeclaration,
        ExportAllDeclaration: checkDeclaration,
        ExportNamedDeclaration: checkDeclaration,
        ImportExpression: (node) => check(node.source, false),
        TSImportType: (node) => check(node.source, true),
        CallExpression(node) {
            if (node.callee.type === 'Identifier' && node.callee.name === 'require') {
                check(node.arguments[0], false);
            }
        },
    };
}

function isTypeOnly(node) {
    if (node.importKind === 'type' || node.exportKind === 'type') {
        return true;
    }
    const specifiers = node.specifiers ?? [];
    return (
        specifiers.length > 0 &&
        specifiers.every(({ exportKind, importKind }) => (importKind ?? exportKind) === 'type')
    );
}

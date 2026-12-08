const testPath =
    /(?:\.test|\.spec|\.test-support|\.test-utils|\.fixture)\.[cm]?[jt]sx?$|\.d\.ts$|(?:^|\/)(?:test|test-support|e2e|agent-e2e|fixtures)\//u;
const appSource = /(?:^|\/)apps\/website\/src\//u;

export const reasonMapSchema = { type: 'object', additionalProperties: { type: 'string' } };

export function repoPath(context) {
    const filename = context.filename.replaceAll('\\', '/');
    const cwd = (context.cwd ?? '').replaceAll('\\', '/');
    return cwd && filename.startsWith(`${cwd}/`) ? filename.slice(cwd.length + 1) : filename;
}

export function isTestPath(path) {
    return testPath.test(path);
}

export function isAppProductPath(path) {
    return appSource.test(path) && !isTestPath(path);
}

export function listedEntry(path, entries) {
    return Object.keys(entries ?? {}).find((entry) => path === entry || path.endsWith(`/${entry}`));
}

export function importSourceVisitors(check) {
    return {
        ImportDeclaration(node) {
            const typeOnly =
                node.importKind === 'type' ||
                (node.specifiers.length > 0 &&
                    node.specifiers.every((specifier) => specifier.importKind === 'type'));
            check(node.source, typeOnly);
        },
        ExportAllDeclaration: (node) => check(node.source, node.exportKind === 'type'),
        ExportNamedDeclaration(node) {
            if (node.source) {
                check(node.source, node.exportKind === 'type');
            }
        },
        ImportExpression: (node) => check(node.source, false),
        CallExpression(node) {
            if (node.callee.type === 'Identifier' && node.callee.name === 'require') {
                check(node.arguments[0], false);
            }
        },
    };
}

export function calleeName(callee) {
    if (callee.type === 'Identifier') {
        return callee.name;
    }
    if (callee.type === 'MemberExpression' && !callee.computed) {
        return callee.property.name;
    }
    return null;
}

export function propertyKey(node) {
    if (node.type !== 'Property' || node.computed) {
        return null;
    }
    return node.key.type === 'Identifier' ? node.key.name : String(node.key.value);
}

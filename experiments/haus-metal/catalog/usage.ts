import { join } from 'node:path';
import ts from 'typescript';
import { referenceSymbol } from './modules';
import { type Export, type Location, location } from './source';

interface Import {
    id: string;
    local: string;
    module: string;
    location: Location;
    test: boolean;
}

interface Use {
    id: string;
    part?: string;
    kind: 'jsx' | 'reference';
    location: Location;
    props?: string[];
    test: boolean;
}

const packageName = /^@(?:heroui|heroui-pro)\/react(?:\/|$)/u;
const sourceFile = /\.[cm]?[jt]sx?$/u;
const testFile = /(?:\.(?:spec|test)\.[^.]+$|\/__(?:tests|mocks)__\/)/u;
const observableProp =
    /^(?:on[A-Z]|aria-|is[A-Z]|default[A-Z]|should[A-Z]|selected|opened|open$|expanded|value$|disabled|variant$|size$|orientation$|placement$|selectionMode$|slot$)/u;

export function readUsage(root: string, exports: Export[]) {
    const folder = join(root, 'apps/website/src');
    const paths = Array.from(new Bun.Glob('**/*').scanSync({ cwd: folder, absolute: true }))
        .filter((file) => sourceFile.test(file))
        .sort();
    const program = ts.createProgram(paths, {
        allowJs: true,
        jsx: ts.JsxEmit.Preserve,
        noLib: true,
        noResolve: true,
        types: [],
    });
    const checker = program.getTypeChecker();
    const lookup = new Map(
        exports.flatMap((entry) =>
            entry.entrypoints.map((module) => [`${module}#${entry.name}`, entry])
        )
    );
    const imports: Import[] = [];
    const uses: Use[] = [];
    const unresolved: { specifier: string; location: Location }[] = [];
    let typeOnlyCount = 0;
    const files = new Set<string>();
    for (const file of program.getSourceFiles()) {
        const bindings = new Map<ts.Symbol, { module: string; imported: string }>();
        const test = testFile.test(file.fileName);
        const record = (name: ts.Identifier, module: string, imported: string) => {
            const symbol = checker.getSymbolAtLocation(name);
            if (symbol) {
                bindings.set(symbol, { module, imported });
            }
            const entry = lookup.get(`${module}#${imported}`);
            if (entry) {
                imports.push({
                    id: entry.id,
                    local: name.text,
                    module,
                    location: location(root, name),
                    test,
                });
            } else if (imported !== '*') {
                unresolved.push({
                    specifier: `${module}#${imported}`,
                    location: location(root, name),
                });
            }
        };
        for (const statement of file.statements) {
            if (
                !ts.isImportDeclaration(statement) ||
                !ts.isStringLiteral(statement.moduleSpecifier) ||
                !packageName.test(statement.moduleSpecifier.text)
            ) {
                continue;
            }
            files.add(file.fileName);
            const module = statement.moduleSpecifier.text;
            const clause = statement.importClause;
            if (!clause) {
                continue;
            }
            const named = clause.namedBindings;
            if (clause.isTypeOnly) {
                typeOnlyCount += named && ts.isNamedImports(named) ? named.elements.length : 1;
                continue;
            }
            if (clause.name) {
                record(clause.name, module, 'default');
            }
            if (named && ts.isNamespaceImport(named)) {
                record(named.name, module, '*');
            } else if (named) {
                for (const member of named.elements) {
                    if (member.isTypeOnly) {
                        typeOnlyCount += 1;
                    } else {
                        record(member.name, module, (member.propertyName ?? member.name).text);
                    }
                }
            }
        }
        const visit = (node: ts.Node) => {
            if (
                ts.isImportDeclaration(node) ||
                ts.isJsxClosingElement(node) ||
                ts.isTypeNode(node)
            ) {
                return;
            }
            if (ts.isIdentifier(node)) {
                const symbol = referenceSymbol(checker, node);
                const binding = symbol && bindings.get(symbol);
                if (binding) {
                    const { segments, expression } = memberPath(node);
                    const name = binding.imported === '*' ? segments.shift() : binding.imported;
                    const entry = name && lookup.get(`${binding.module}#${name}`);
                    if (entry) {
                        uses.push(observedSite(root, node, expression, entry, segments, test));
                    } else if (binding.imported === '*') {
                        unresolved.push({
                            specifier: `${binding.module}#${name ?? '*'}`,
                            location: location(root, node),
                        });
                    }
                }
            }
            const target = dynamicImport(node);
            if (target) {
                unresolved.push({ specifier: target, location: location(root, node) });
            }
            ts.forEachChild(node, visit);
        };
        if (bindings.size > 0 || file.text.includes('@heroui')) {
            visit(file);
        }
    }
    return {
        sourceFileCount: paths.length,
        importingFileCount: files.size,
        typeOnlyCount,
        imports,
        uses,
        unresolved,
    };
}

function observedSite(
    root: string,
    node: ts.Identifier,
    expression: ts.Node,
    entry: Export,
    segments: string[],
    test: boolean
) {
    const parent = expression.parent;
    const jsx =
        (ts.isJsxOpeningElement(parent) || ts.isJsxSelfClosingElement(parent)) &&
        parent.tagName === expression;
    return {
        id: entry.id,
        part: segments.join('.') || undefined,
        kind: jsx ? 'jsx' : 'reference',
        location: location(root, node),
        props: jsx ? attributes(parent.attributes) : undefined,
        test,
    } satisfies Use;
}

function dynamicImport(node: ts.Node) {
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        const target = node.arguments[0];
        if (target && ts.isStringLiteral(target) && packageName.test(target.text)) {
            return target.text;
        }
    }
    return undefined;
}

function memberPath(node: ts.Identifier) {
    const segments: string[] = [];
    let expression: ts.Node = node;
    let parent = expression.parent;
    while (ts.isPropertyAccessExpression(parent) && parent.expression === expression) {
        segments.push(parent.name.text);
        expression = parent;
        parent = expression.parent;
    }
    return { segments, expression };
}

function attributes({ properties }: ts.JsxAttributes) {
    return properties
        .flatMap((attribute) => {
            if (
                !ts.isJsxAttribute(attribute) ||
                !ts.isIdentifier(attribute.name) ||
                !observableProp.test(attribute.name.text)
            ) {
                return [];
            }
            const value = attribute.initializer;
            return [
                value &&
                ts.isStringLiteral(value) &&
                (attribute.name.text === 'variant' ||
                    attribute.name.text === 'placement' ||
                    attribute.name.text === 'orientation' ||
                    attribute.name.text === 'size')
                    ? `${attribute.name.text}=${value.text}`
                    : attribute.name.text,
            ];
        })
        .sort();
}

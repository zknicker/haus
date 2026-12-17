import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

export interface Binding {
    file: string;
    name: string;
    module?: string;
}

interface SourceModule {
    tree: ts.SourceFile;
    declarations: Map<string, ts.Node>;
    imports: Map<string, Binding>;
    exports: Map<string, Binding>;
    stars: string[];
}

const declarations = new Map<string, SourceModule>();

export function moduleExports(file: string, visited = new Set<string>()) {
    if (visited.has(file)) {
        return new Map();
    }
    visited.add(file);
    const source = loadModule(file);
    const exports = new Map(source.exports);
    for (const target of source.stars) {
        const nested = relativeBinding(file, target, '*');
        for (const [name, binding] of moduleExports(nested.file, visited)) {
            if (name !== 'default' && !exports.has(name)) {
                exports.set(name, binding);
            }
        }
    }
    return exports;
}

export function runtimeChecker(directory: string) {
    const files = Array.from(
        new Bun.Glob('dist/**/*.{js,cjs,mjs}').scanSync({
            cwd: directory,
            absolute: true,
        })
    );
    const available = new Set(files);
    const options: ts.CompilerOptions = { allowJs: true, noLib: true, noResolve: true, types: [] };
    const host = ts.createCompilerHost(options);
    const original = host.getSourceFile;
    host.getSourceFile = (file, ...args) =>
        available.has(file) ? loadModule(file).tree : original(file, ...args);
    return ts.createProgram(files, options, host).getTypeChecker();
}

export function referenceSymbol(checker: ts.TypeChecker, node: ts.Identifier) {
    return ts.isShorthandPropertyAssignment(node.parent)
        ? checker.getShorthandAssignmentValueSymbol(node.parent)
        : checker.getSymbolAtLocation(node);
}

export function loadModule(file: string) {
    const existing = declarations.get(file);
    if (existing) {
        return existing;
    }
    const tree = ts.createSourceFile(
        file,
        readFileSync(file, 'utf8'),
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.JS
    );
    const source: SourceModule = {
        tree,
        declarations: new Map(),
        imports: new Map(),
        exports: new Map(),
        stars: [],
    };
    for (const node of tree.statements) {
        if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
            scanImport(source, node.importClause, node.moduleSpecifier.text);
        } else if (ts.isExportDeclaration(node)) {
            scanExport(source, node);
        } else {
            scanDeclaration(source, node);
        }
    }
    declarations.set(file, source);
    return source;
}

function scanImport(source: SourceModule, clause: ts.ImportClause | undefined, from: string) {
    if (!clause) {
        return;
    }
    const file = source.tree.fileName;
    if (clause.name) {
        source.imports.set(clause.name.text, relativeBinding(file, from, 'default'));
    }
    const named = clause.namedBindings;
    if (named && ts.isNamespaceImport(named)) {
        source.imports.set(named.name.text, relativeBinding(file, from, '*'));
    } else if (named) {
        for (const member of named.elements) {
            source.imports.set(
                member.name.text,
                relativeBinding(file, from, (member.propertyName ?? member.name).text)
            );
        }
    }
}

function scanExport(source: SourceModule, node: ts.ExportDeclaration) {
    const file = source.tree.fileName;
    const from =
        node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)
            ? node.moduleSpecifier.text
            : undefined;
    const clause = node.exportClause;
    if (clause && ts.isNamedExports(clause)) {
        for (const entry of clause.elements) {
            const name = (entry.propertyName ?? entry.name).text;
            source.exports.set(
                entry.name.text,
                from ? relativeBinding(file, from, name) : { file, name }
            );
        }
    } else if (from && !clause) {
        source.stars.push(from);
    } else if (from && clause && ts.isNamespaceExport(clause)) {
        source.exports.set(clause.name.text, relativeBinding(file, from, '*'));
    }
}

function scanDeclaration(source: SourceModule, node: ts.Statement) {
    const file = source.tree.fileName;
    if (ts.isExportAssignment(node)) {
        source.declarations.set('default', node.expression);
        source.exports.set('default', { file, name: 'default' });
        return;
    }
    const modifiers = ts.canHaveModifiers(node) ? ts.getModifiers(node) : undefined;
    const exported = modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword);
    const isDefault = modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword);
    const declared = ts.isVariableStatement(node)
        ? node.declarationList.declarations
        : ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)
          ? [node]
          : [];
    for (const item of declared) {
        const name =
            item.name && ts.isIdentifier(item.name)
                ? item.name.text
                : isDefault
                  ? 'default'
                  : undefined;
        if (name) {
            source.declarations.set(name, item);
            if (exported) {
                source.exports.set(isDefault ? 'default' : name, { file, name });
            }
        }
    }
}

function relativeBinding(file: string, from: string, name: string) {
    const binding: Binding = from.startsWith('.')
        ? { file: join(file, '..', from), name }
        : { file, name, module: from };
    return binding;
}

export function bindingKey({ file, name, module }: Binding) {
    return JSON.stringify(module ? [module, name] : [file, name]);
}

export function resolveBinding(binding: Binding, visited = new Set<string>()) {
    const key = bindingKey(binding);
    if (binding.module || visited.has(key)) {
        return binding;
    }
    visited.add(key);
    const source = loadModule(binding.file);
    const declaration = source.declarations.get(binding.name);
    const alias = declaration && ts.isVariableDeclaration(declaration) && declaration.initializer;
    const next =
        alias && ts.isIdentifier(alias)
            ? { file: binding.file, name: alias.text }
            : (source.imports.get(binding.name) ?? source.exports.get(binding.name));
    const resolved: Binding = next ? resolveBinding(next, visited) : binding;
    return resolved;
}

interface Member {
    name: string;
    binding: Binding;
    node: ts.Node;
}

export function compoundParts(binding: Binding, visited = new Set<string>()) {
    const members: Member[] = [];
    const key = bindingKey(binding);
    if (binding.module || visited.has(key)) {
        return members;
    }
    visited.add(key);
    const declaration = loadModule(binding.file).declarations.get(binding.name);
    if (declaration && ts.isVariableDeclaration(declaration) && declaration.initializer) {
        members.push(...compoundMembers(binding.file, declaration.initializer, visited));
    }
    visited.delete(key);
    return members;
}

function compoundMembers(file: string, initializer: ts.Expression, visited: Set<string>) {
    const members: Member[] = [];
    for (const argument of assignedObjects(initializer)) {
        if (!ts.isObjectLiteralExpression(argument)) {
            continue;
        }
        for (const property of argument.properties) {
            if (
                !(
                    ts.isPropertyAssignment(property) || ts.isShorthandPropertyAssignment(property)
                ) ||
                !ts.isIdentifier(property.name)
            ) {
                continue;
            }
            const value = ts.isPropertyAssignment(property) ? property.initializer : property.name;
            const assigned = assignedRoot(value);
            if (!ts.isIdentifier(assigned)) {
                continue;
            }
            const binding = resolveBinding({ file, name: assigned.text });
            const name = property.name.text;
            const descendants: Member[] = ts.isIdentifier(value)
                ? compoundParts(binding, visited)
                : compoundMembers(file, value, visited);
            members.push({ name, binding, node: property });
            members.push(
                ...descendants.map((member) => ({ ...member, name: `${name}.${member.name}` }))
            );
        }
    }
    return members;
}

function assignment(node: ts.Expression) {
    return ts.isCallExpression(node) && node.expression.getText() === 'Object.assign'
        ? node
        : undefined;
}

function assignedObjects(node: ts.Expression) {
    return assignment(node)?.arguments.slice(1) ?? [node];
}

function assignedRoot(node: ts.Expression) {
    return assignment(node)?.arguments[0] ?? node;
}

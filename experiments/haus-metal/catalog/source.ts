import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { z } from 'zod';
import {
    type Binding,
    bindingKey,
    compoundParts,
    loadModule,
    moduleExports,
    referenceSymbol,
    resolveBinding,
    runtimeChecker,
} from './modules';

export interface Location {
    file: string;
    line: number;
    column: number;
}

export interface Primitive {
    module: string;
    symbol: string;
    location: Location;
}

export interface Part {
    name: string;
    source: Location;
    aliases: string[];
    primitives: Primitive[];
}

export interface Export {
    id: string;
    name: string;
    kind: 'component' | 'part' | 'utility' | 'external';
    entrypoints: string[];
    source: Location;
    importedFrom?: string;
    parts: Part[];
    primitives: Primitive[];
}

const manifest = z.object({
    name: z.string(),
    version: z.string(),
    exports: z.record(
        z.string(),
        z.union([
            z.string(),
            z.object({
                import: z.string().optional(),
                default: z.string().optional(),
            }),
        ])
    ),
});
const jsFile = /\.[cm]?js$/u;
const ariaModule =
    /^(@react-aria\/|@react-stately\/|react-aria(?:-components)?(?:\/|$)|react-stately(?:\/|$))/u;
const renderModule = /^(react|react\/jsx-runtime|react\/jsx-dev-runtime)$/u;
const renderCalls = new Set(['jsx', 'jsxs', 'jsxDEV', 'createElement', 'forwardRef', 'memo']);
const publicSymbol = /^[A-Z][a-zA-Z0-9]+$/u;
const utilitySuffix = /(?:Context|Provider|Value)$/u;

export function location(root: string, node: ts.Node) {
    const tree = node.getSourceFile();
    const at = tree.getLineAndCharacterOfPosition(node.getStart());
    return {
        file: relative(root, tree.fileName),
        line: at.line + 1,
        column: at.character + 1,
    } satisfies Location;
}

export function readPackage(root: string, name: string) {
    const directory = join(root, 'apps/website/node_modules', name);
    const path = join(directory, 'package.json');
    let content: string;
    try {
        content = readFileSync(path, 'utf8');
    } catch (error) {
        throw new Error(
            `Install the website dependencies, including the licensed HeroUI Pro artifact. Missing ${path}`,
            { cause: error }
        );
    }
    const metadata = manifest.parse(JSON.parse(content));
    if (metadata.name !== name) {
        throw new Error(`Expected ${name} at ${path}, found ${metadata.name}`);
    }
    const groups = new Map<string, { name: string; entrypoint: string; binding: Binding }[]>();
    for (const [key, entry] of Object.entries(metadata.exports)) {
        const source = typeof entry === 'string' ? entry : (entry.import ?? entry.default);
        if (!(source && jsFile.test(source))) {
            continue;
        }
        const entrypoint = key === '.' ? name : name + key.slice(1);
        for (const [symbol, origin] of moduleExports(join(directory, source))) {
            const binding = resolveBinding(origin);
            const id = JSON.stringify([symbol, binding.file, binding.name, binding.module]);
            const entries = groups.get(id) ?? [];
            entries.push({ name: symbol, entrypoint, binding });
            groups.set(id, entries);
        }
    }
    const byBinding = new Map<string, string[]>();
    const candidates = Array.from(groups.values(), (entries) => {
        const first = entries.find((entry) => entry.entrypoint === name) ?? entries[0]!;
        const { binding } = first;
        const id = `${first.entrypoint}#${first.name}`;
        const key = bindingKey(binding);
        byBinding.set(key, [...(byBinding.get(key) ?? []), id]);
        return {
            id,
            binding,
            name: first.name,
            entrypoints: entries.map((entry) => entry.entrypoint).sort(),
        };
    });
    const usedAsPart = new Set<string>();
    const checker = runtimeChecker(directory);
    const exports: Export[] = candidates.map(({ binding, ...entry }) => {
        const { tree, declarations: local } = loadModule(binding.file);
        const declaration = local.get(binding.name) ?? tree;
        const members =
            binding.module || !publicSymbol.test(entry.name) ? [] : compoundParts(binding);
        const parts = members.map(({ name: member, binding: partBinding, node }) => {
            const aliases = byBinding.get(bindingKey(partBinding)) ?? [];
            for (const alias of aliases) {
                usedAsPart.add(alias);
            }
            return {
                name: member,
                source: location(root, node),
                aliases,
                primitives: inspect(root, partBinding, checker).primitives,
            };
        });
        const { primitives, renders } = inspect(root, binding, checker);
        let kind: Export['kind'] = 'utility';
        if (binding.module) {
            kind = 'external';
        } else if (
            members.length > 0 ||
            (publicSymbol.test(entry.name) && !utilitySuffix.test(entry.name) && renders)
        ) {
            kind = 'component';
        }
        return {
            ...entry,
            kind,
            source: location(root, declaration),
            importedFrom: binding.module,
            parts,
            primitives,
        };
    });
    for (const entry of exports) {
        if (usedAsPart.has(entry.id) && entry.parts.length === 0 && entry.kind === 'component') {
            entry.kind = 'part';
        }
    }
    return {
        name,
        version: metadata.version,
        exports: exports.sort((a, b) => a.id.localeCompare(b.id)),
    };
}

function inspect(root: string, start: Binding, checker: ts.TypeChecker) {
    const primitives = new Map<string, Primitive>();
    const seen = new Set<string>();
    let renders = false;
    function follow(binding: Binding, use?: ts.Node) {
        const key = bindingKey(binding);
        if (binding.module) {
            if (ariaModule.test(binding.module)) {
                primitives.set(key, {
                    module: binding.module,
                    symbol: binding.name,
                    location: location(root, use ?? loadModule(binding.file).tree),
                });
            }
            renders ||= renderModule.test(binding.module) && renderCalls.has(binding.name);
            return;
        }
        if (seen.has(key)) {
            return;
        }
        seen.add(key);
        const source = loadModule(binding.file);
        const declaration = source.declarations.get(binding.name);
        if (!declaration) {
            return;
        }
        const visit = (node: ts.Node) => {
            if (ts.isIdentifier(node)) {
                const symbol = referenceSymbol(checker, node)?.declarations?.[0];
                if (symbol) {
                    if (
                        ts.isImportSpecifier(symbol) ||
                        ts.isNamespaceImport(symbol) ||
                        ts.isImportClause(symbol)
                    ) {
                        const imported = source.imports.get(node.text);
                        if (imported) {
                            const name =
                                imported.name === '*' && ts.isPropertyAccessExpression(node.parent)
                                    ? node.parent.name.text
                                    : imported.name;
                            follow(resolveBinding({ ...imported, name }), node);
                        }
                    } else if (source.declarations.get(node.text) === symbol) {
                        follow({ file: binding.file, name: node.text }, node);
                    }
                }
            }
            ts.forEachChild(node, visit);
        };
        visit(declaration);
    }
    follow(start);
    return {
        primitives: Array.from(primitives.values()).sort(
            (a, b) => a.module.localeCompare(b.module) || a.symbol.localeCompare(b.symbol)
        ),
        renders,
    };
}

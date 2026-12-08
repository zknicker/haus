import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface SchemaItem {
    hasExplicitSensitivity: boolean;
    isInternal: boolean;
    isRequiredInProduction: boolean;
    isSensitive: boolean;
    name: string;
}

export const varlockBuiltins = new Set(['VARLOCK_ENV']);

const schemaItemPattern = /^([A-Z][A-Z0-9_]*)=/u;
const bareRequiredPattern = /@required(\s|$)/u;

export function readSchemaItems(schemaPath: string): SchemaItem[] {
    const contents = readFileSync(schemaPath, 'utf8');
    const dividerIndex = contents.indexOf('\n# ---');
    const body = dividerIndex === -1 ? contents : contents.slice(dividerIndex + 6);

    const items: SchemaItem[] = [];
    let decorators: string[] = [];

    for (const line of body.split('\n')) {
        if (line.startsWith('#')) {
            decorators.push(line);
            continue;
        }

        const match = schemaItemPattern.exec(line);
        if (match) {
            const attached = decorators.join(' ');
            items.push({
                hasExplicitSensitivity:
                    attached.includes('@sensitive') || attached.includes('@public'),
                isInternal: attached.includes('@internal'),
                isRequiredInProduction:
                    bareRequiredPattern.test(attached) ||
                    attached.includes('@required=forEnv(production'),
                isSensitive: attached.includes('@sensitive'),
                name: match[1],
            });
        }

        decorators = [];
    }

    return items;
}

export function deliverableNames(items: SchemaItem[]): Set<string> {
    return new Set(
        items
            .filter((item) => !(item.isInternal || varlockBuiltins.has(item.name)))
            .map((item) => item.name)
    );
}

export const serverEnvModulePath = 'apps/server/src/config/env.ts';

export const serverRuntimeEnvironmentNames = new Set([
    'BUN_FEATURE_FLAG_DISABLE_SQL_AUTO_PIPELINING',
]);

export function serverEnvironmentNames(moduleSource: string): string[] {
    const body = moduleSource.slice(moduleSource.indexOf('const envSchema'));
    return [...body.matchAll(/^ {8}([A-Z][A-Z0-9_]*):/gmu)].map((match) => match[1]);
}

function readServerEnvModule(repositoryRoot: string): string {
    return readFileSync(join(repositoryRoot, serverEnvModulePath), 'utf8');
}

export function deliveredEnvironmentNames(repositoryRoot: string): Set<string> {
    return new Set([
        ...serverEnvironmentNames(readServerEnvModule(repositoryRoot)),
        ...serverRuntimeEnvironmentNames,
    ]);
}

export interface RenderedEntry {
    isEmpty: boolean;
    name: string;
}

const renderedLinePattern = /^([A-Z][A-Z0-9_]*)=(.*)$/u;

export function readRenderedEnvironment(path: string): RenderedEntry[] {
    const entries: RenderedEntry[] = [];

    for (const line of readFileSync(path, 'utf8').split('\n')) {
        const match = renderedLinePattern.exec(line);
        if (match) {
            const assigned = match[2].trim();
            entries.push({
                isEmpty: assigned === '' || assigned === `''` || assigned === '""',
                name: match[1],
            });
        }
    }

    return entries;
}

export function readRenderedEnvironmentNames(path: string): string[] {
    return readRenderedEnvironment(path).map((entry) => entry.name);
}

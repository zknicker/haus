#!/usr/bin/env bun
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    deliveredEnvironmentNames,
    type RenderedEntry,
    readRenderedEnvironment,
    readSchemaItems,
    type SchemaItem,
} from './lib/env-schema.ts';

const repositoryRoot = fileURLToPath(new URL('../', import.meta.url));
const defaultTarget = '/Users/zknicker/srv/haus/config/server.env';

export function collectDeliveryIssues(
    items: SchemaItem[],
    deliveredSet: Set<string>,
    entries: RenderedEntry[]
): string[] {
    const byName = new Map(items.map((item) => [item.name, item]));
    const issues: string[] = [];
    const delivered = new Map(entries.map((entry) => [entry.name, entry]));

    for (const name of [...delivered.keys()].sort()) {
        const item = byName.get(name);
        if (!item) {
            issues.push(`${name} is delivered to the Server but .env.schema does not declare it.`);
            continue;
        }
        if (item.isInternal) {
            issues.push(
                `${name} is @internal but reached the delivered environment; machinery credentials must never be delivered.`
            );
            continue;
        }
        if (!deliveredSet.has(name)) {
            issues.push(
                `${name} reached the delivered environment but the Server does not read it; only the rendered contract belongs in config/server.env.`
            );
        }
    }

    for (const item of items) {
        if (!(deliveredSet.has(item.name) && item.isRequiredInProduction)) {
            continue;
        }
        const entry = delivered.get(item.name);
        if (!entry) {
            issues.push(
                `${item.name} is required in production but is missing from the delivered environment.`
            );
        } else if (entry.isEmpty) {
            issues.push(
                `${item.name} is required in production but was delivered with an empty value.`
            );
        }
    }

    return issues;
}

function main() {
    const target = process.argv[2] ?? defaultTarget;
    const items = readSchemaItems(join(repositoryRoot, '.env.schema'));
    const deliveredSet = deliveredEnvironmentNames(repositoryRoot);
    const entries = readRenderedEnvironment(target);
    const issues = collectDeliveryIssues(items, deliveredSet, entries);

    if (issues.length > 0) {
        console.error('Delivered Server environment does not match the contract:');
        for (const issue of issues) {
            console.error(`- ${issue}`);
        }
        process.exit(1);
    }

    console.log(
        `Delivered Server environment matches the contract (${entries.length} of ${deliveredSet.size} contract names delivered, none stale, every production-required value present).`
    );
}

if (import.meta.main) {
    main();
}

#!/usr/bin/env bun
import { execFileSync } from 'node:child_process';
import { chmodSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    deliverableNames,
    deliveredEnvironmentNames,
    readSchemaItems,
    serverEnvironmentNames,
    serverEnvModulePath,
    serverRuntimeEnvironmentNames,
} from './lib/env-schema.ts';

const repositoryRoot = fileURLToPath(new URL('../', import.meta.url));
const defaultTarget = '/Users/zknicker/srv/haus/config/server.env';
const serviceUser = '_haus_server';

export function shellQuote(value: string) {
    return `'${value.replaceAll("'", `'\\''`)}'`;
}

function readReleasedEnvModule(revision: string) {
    try {
        return execFileSync('git', ['show', `${revision}:${serverEnvModulePath}`], {
            cwd: repositoryRoot,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe'],
        });
    } catch {
        return null;
    }
}

export function assertContractsAgree(released: string[], current: string[], revision: string) {
    const releasedSet = new Set(released);
    const currentSet = new Set(current);
    const missing = current.filter(
        (name) => !(releasedSet.has(name) || serverRuntimeEnvironmentNames.has(name))
    );
    const extra = released.filter((name) => !currentSet.has(name));

    if (missing.length === 0 && extra.length === 0) {
        return;
    }

    const detail = [
        missing.length > 0 &&
            `this checkout delivers ${missing.join(', ')}, which it does not read`,
        extra.length > 0 && `it reads ${extra.join(', ')}, which this checkout does not deliver`,
    ]
        .filter(Boolean)
        .join('; ');

    throw new Error(
        `The Server released at ${revision.slice(0, 12)} does not share this revision's environment contract: ${detail}. ` +
            'Deploy a release built from a revision whose Server environment matches the contract, ' +
            'or restore config/server.env by hand before activating that release.'
    );
}

function parseArguments(args: string[]) {
    let target = defaultTarget;
    let sourceRevision: string | null = null;

    for (let index = 0; index < args.length; index += 1) {
        const value = args[index + 1];
        if (args[index] === '--target' && value) {
            target = value;
            index += 1;
        } else if (args[index] === '--source-revision' && value) {
            sourceRevision = value;
            index += 1;
        }
    }

    return { sourceRevision, target };
}

export function renderEnvironmentFile(names: string[], values: NodeJS.ProcessEnv) {
    const lines = [
        '# Delivered runtime copy of the Haus Server environment.',
        '# Rendered from the repository .env.schema by scripts/render-server-env.ts',
        '# during a deploy. Do not edit: the next deploy overwrites it, and the',
        '# schema is the only owner of every value below.',
    ];
    const rendered: string[] = [];

    for (const name of [...names].sort()) {
        const value = values[name];
        if (value === undefined || value === '') {
            continue;
        }
        lines.push(`${name}=${shellQuote(value)}`);
        rendered.push(name);
    }

    return { contents: `${lines.join('\n')}\n`, rendered };
}

function main() {
    if (process.env.VARLOCK_ENV && process.env.VARLOCK_ENV !== 'production') {
        throw new Error('render-server-env must run under VARLOCK_ENV=production.');
    }

    const { sourceRevision, target } = parseArguments(process.argv.slice(2));
    const deliverable = deliverableNames(readSchemaItems(join(repositoryRoot, '.env.schema')));
    const names = [...deliveredEnvironmentNames(repositoryRoot)];

    if (names.every((name) => serverRuntimeEnvironmentNames.has(name))) {
        throw new Error(
            'No names were extracted from the Server typed env module; refusing to render an empty environment.'
        );
    }

    if (sourceRevision) {
        const releasedModule = readReleasedEnvModule(sourceRevision);
        if (releasedModule === null) {
            throw new Error(
                `Could not read ${serverEnvModulePath} at ${sourceRevision.slice(0, 12)}. ` +
                    'The deploy checkout needs full history (fetch-depth: 0) to compare the released contract.'
            );
        }
        assertContractsAgree(serverEnvironmentNames(releasedModule), names, sourceRevision);
    }

    const unknown = names.filter((name) => !deliverable.has(name));
    if (unknown.length > 0) {
        throw new Error(
            `The Server validates ${unknown.join(', ')}, which .env.schema does not deliver.`
        );
    }

    const { contents, rendered } = renderEnvironmentFile(names, process.env);

    const staging = `${target}.staging`;
    writeFileSync(staging, contents, { mode: 0o600 });
    chmodSync(staging, 0o600);
    execFileSync('/bin/chmod', ['+a', `${serviceUser} allow read`, staging]);
    renameSync(staging, target);

    console.log(`Rendered ${rendered.length} Server environment names to ${target}:`);
    for (const name of rendered) {
        console.log(`  ${name}`);
    }
}

if (import.meta.main) {
    main();
}

import { constants } from 'node:fs';
import { open, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { hasCode } from '../durable-json.ts';
import { RepoCheckoutError } from './git.ts';
import { worktreeGitDirs } from './worktree-marker.ts';

export const repoRulesMaxChars = 16_000;
const cutLength = repoRulesMaxChars.toLocaleString('en-US');

export type RepoRules =
    | { kind: 'none' }
    | { file: string; kind: 'delivered' }
    | { cut: boolean; file: string; kind: 'new'; text: string };

export async function deliverRepoRules(path: string, sessionGeneration: number) {
    const found = await readRules(path);
    if (found === null) {
        return { kind: 'none' } satisfies RepoRules;
    }
    const record = await deliveryRecord(path);
    const delivered = Number((await readFile(record, 'utf8').catch(missingAsEmpty)).trim());
    if (Number.isInteger(delivered) && delivered >= sessionGeneration) {
        return { file: found.file, kind: 'delivered' } satisfies RepoRules;
    }
    await writeFile(record, `${sessionGeneration}\n`);
    const text = found.text.trimEnd();
    const cut = text.length > repoRulesMaxChars;
    return {
        cut,
        file: found.file,
        kind: 'new',
        text: cut ? text.slice(0, repoRulesMaxChars) : text,
    } satisfies RepoRules;
}

export function repoRulesText(rules: RepoRules) {
    switch (rules.kind) {
        case 'none':
            return null;
        case 'delivered':
            return `This repo's rules in ${rules.file} came with an earlier checkout in this session.`;
        case 'new':
            return [
                `This repo's rules, from ${rules.file}:`,
                '',
                rules.text,
                ...(rules.cut
                    ? ['', `[Cut at ${cutLength} characters; read the rest in ${rules.file}.]`]
                    : []),
            ].join('\n');
        default:
            return rules satisfies never;
    }
}

async function readRules(path: string) {
    for (const name of ['AGENTS.md', 'CLAUDE.md']) {
        const file = join(path, name);
        const text = await readRegularFile(file);
        if (text !== null && text.trim() !== '') {
            return { file, text };
        }
    }
    return null;
}

async function readRegularFile(file: string) {
    const handle = await open(
        file,
        constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
    ).catch((cause: unknown) => {
        if (hasCode(cause, 'ENOENT') || hasCode(cause, 'ELOOP')) {
            return null;
        }
        throw cause;
    });
    if (handle === null) {
        return null;
    }
    try {
        const stats = await handle.stat();
        return stats.isFile() ? await handle.readFile('utf8') : null;
    } finally {
        await handle.close();
    }
}

async function deliveryRecord(path: string) {
    const dirs = await worktreeGitDirs(path);
    if (dirs === null) {
        throw new RepoCheckoutError(`${path} is not a git worktree.`);
    }
    return join(dirs.admin, 'haus-rules-delivered');
}

function missingAsEmpty(cause: unknown) {
    if (hasCode(cause, 'ENOENT')) {
        return '';
    }
    throw cause;
}

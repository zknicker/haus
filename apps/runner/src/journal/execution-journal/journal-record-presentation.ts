import { readFile, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import {
    EXECUTION_JOURNAL_REASONING_MAX_CHARS,
    EXECUTION_JOURNAL_SUBAGENT_LABEL_MAX_CHARS,
    type ExecutionJournalResult,
    type ExecutionJournalTool,
    type ExecutionJournalUploadRecord,
    type ExecutionJournalValue,
    createJournalRedactor,
    isSecretKey,
} from '@haus/api';
import type { JournalRecord } from './execution-journal-records.ts';
import { whenMissing } from './journal-upload-ledger.ts';

export type JournalRecordPresenter = (record: JournalRecord) => ExecutionJournalUploadRecord[];

export async function createJournalRecordPresenter(input: {
    agentRoot: string;
    knownSecrets: readonly string[];
}) {
    const proxyToken = await readFile(join(input.agentRoot, 'runtime', 'proxy-token'), 'utf8')
        .then((token) => token.trim())
        .catch(whenMissing(''));
    const redact = createJournalRedactor([...input.knownSecrets, proxyToken]);
    const relativize = pathRelativizer(await agentPathAliases(input.agentRoot));
    return presentJournalRecord((text) => wellFormed(relativize(redact(text))));
}

export function presentJournalRecord(text: (value: string) => string) {
    const value = (input: ExecutionJournalValue | undefined) => mapValue(input, text);
    const label = (input: string) => clip(text(input), EXECUTION_JOURNAL_SUBAGENT_LABEL_MAX_CHARS);
    const result = (input: ExecutionJournalResult | undefined) =>
        input && { ...input, error: value(input.error), output: value(input.output) };
    const tool = (input: ExecutionJournalTool) =>
        ({
            ...input,
            error: value(input.error),
            final: result(input.final),
            input: value(input.input),
            output: value(input.output),
            preliminary: result(input.preliminary),
            subagent: input.subagent && {
                ...input.subagent,
                label: label(input.subagent.label),
                latestAction: input.subagent.latestAction && label(input.subagent.latestAction),
            },
        }) satisfies ExecutionJournalTool;
    const reasoning = (input: string) => clip(text(input), EXECUTION_JOURNAL_REASONING_MAX_CHARS);
    return ((record) => {
        switch (record.type) {
            case 'open': {
                const { reasoning: blocks, tools, ...header } = record.document;
                return [
                    {
                        document: { ...header, error: value(header.error), tools: [] },
                        type: 'open',
                    },
                    ...tools.map((entry) => ({ tool: tool(entry), type: 'tool' as const })),
                    ...(blocks ?? []).map((block) => ({
                        block: { ...block, text: reasoning(block.text) },
                        type: 'reasoning' as const,
                    })),
                ];
            }
            case 'tool-call':
                return [{ ...record, input: value(record.input) }];
            case 'tool-result':
                return [{ ...record, output: value(record.output) }];
            case 'subagent':
                return [
                    {
                        ...record,
                        patch: {
                            ...record.patch,
                            label: record.patch.label && label(record.patch.label),
                            latestAction:
                                record.patch.latestAction && label(record.patch.latestAction),
                        },
                    },
                ];
            case 'reasoning-append':
                return [{ ...record, text: text(record.text) }];
            case 'interrupt':
            case 'finish':
                return [{ ...record, error: value(record.error) }];
            default:
                return [record];
        }
    }) satisfies JournalRecordPresenter;
}

function mapValue(value: ExecutionJournalValue | undefined, text: (value: string) => string) {
    if (typeof value === 'string') {
        return text(value);
    }
    if (Array.isArray(value)) {
        const items: ExecutionJournalValue[] = value.map((item) => mapValue(item, text) ?? null);
        return items;
    }
    if (value && typeof value === 'object') {
        const entries: Record<string, ExecutionJournalValue> = Object.fromEntries(
            Object.entries(value).map(([key, item]) => [
                wellFormed(key),
                typeof item === 'string' && item.length > 0 && isSecretKey(key)
                    ? '[redacted]'
                    : (mapValue(item, text) ?? null),
            ])
        );
        return entries;
    }
    return value;
}

interface PathAlias {
    readonly bare: string;
    readonly prefix: string;
    readonly root: string;
}

async function agentPathAliases(agentRoot: string) {
    const directories: PathAlias[] = [
        { bare: '<workspace>', prefix: '', root: join(agentRoot, 'workspace') },
        { bare: '~', prefix: '~/', root: join(agentRoot, 'home') },
    ];
    const aliases: PathAlias[] = [];
    for (const directory of directories) {
        aliases.push(directory);
        const resolved = await realpath(directory.root).catch(whenMissing(directory.root));
        if (resolved !== directory.root) {
            aliases.push({ ...directory, root: resolved });
        }
    }
    return aliases;
}

export function pathRelativizer(aliases: readonly PathAlias[]) {
    const patterns = aliases.map(({ bare, prefix, root }) => ({
        bare,
        prefix,
        pattern: new RegExp(`${escapeRegExp(root)}(/|(?![\\w.-]))`, 'gu'),
    }));
    return ((value) =>
        patterns.reduce(
            (text, { bare, pattern, prefix }) =>
                text.includes('/')
                    ? text.replace(pattern, (_match, slash: string) => (slash ? prefix : bare))
                    : text,
            value
        )) satisfies (value: string) => string;
}

function wellFormed(value: string) {
    return value
        .replaceAll('\u0000', '')
        .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/gu, '�');
}

function clip(value: string, max: number) {
    return value.length > max ? value.slice(0, max) : value;
}

function escapeRegExp(value: string) {
    return value.replaceAll(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

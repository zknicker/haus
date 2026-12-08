import { agentThoughtActionMaxLength } from '@haus/api';
import { readShellCommand, unwrapShell } from '@haus/api/haus-cli-command';
import type { ComputerToolClassification } from '../activity/activity-tool-fixtures.ts';
import type { ComputerAgentActivityCategory } from '../activity/agent-activity.ts';
import { type NativeImageToolAction, nativeImageToolAction } from '../activity/generated-images.ts';
import { isSecretName, scrubCommandLine, scrubPhrase } from './thought-action-scrub.ts';

const describedCategories = new Set<ComputerAgentActivityCategory>([
    'browsing',
    'delegating',
    'editing_files',
    'reading_files',
    'running_command',
    'searching_web',
    'using_tool',
]);

export function describeToolAction(action: {
    classification: ComputerToolClassification;
    input: unknown;
    nativeName?: string;
    readPath?: string;
    runtimeId?: string;
    toolName: string;
}): string | null {
    const { classification } = action;
    if (classification.outcome === 'skip' || !describedCategories.has(classification.category)) {
        return null;
    }
    if (action.readPath) {
        return fileAction('read', action.readPath);
    }
    const fields = inputFields(action.input);
    const media = action.runtimeId
        ? nativeImageToolAction(action.runtimeId, action.toolName)
        : undefined;
    if (media) {
        return mediaAction(media, fields);
    }
    switch (classification.category) {
        case 'running_command': {
            const command = readShellCommand(action.input);
            return command ? bounded(scrubCommandLine(unwrapShell(command.trim()))) : null;
        }
        case 'reading_files':
        case 'editing_files':
            return fileToolAction(
                classification.category === 'reading_files' ? 'read' : 'edit',
                fields
            );
        case 'searching_web': {
            const query = textField(fields, ['query', 'q', 'search_query']);
            return query ? bounded(`web search: ${scrubPhrase(query)}`) : 'web search';
        }
        case 'delegating': {
            const description = textField(fields, ['description']);
            return description
                ? bounded(`delegate to a sub-agent: ${scrubPhrase(description)}`)
                : 'delegate to a sub-agent';
        }
        case 'browsing': {
            const url = textField(fields, ['url', 'uri', 'href']);
            return url ? bounded(`browse ${scrubCommandLine(url)}`) : null;
        }
        default:
            return toolAction(action.nativeName ?? action.toolName, fields);
    }
}

export function describeFileChange(input: unknown): string | null {
    const fields = inputFields(input);
    const path = textField(fields, ['path']);
    if (!path) {
        return null;
    }
    const event = textField(fields, ['event']);
    return fileAction(event === 'add' ? 'create' : event === 'delete' ? 'delete' : 'edit', path);
}

const mediaVerbs: Record<NativeImageToolAction, string> = {
    edit: 'edit an image',
    generate: 'generate an image',
    video: 'make a video',
};

function mediaAction(media: NativeImageToolAction, fields: Record<string, unknown>): string | null {
    const prompt = textField(fields, ['prompt']);
    const scrubbed = prompt ? scrubPhrase(prompt) : '';
    return bounded(scrubbed ? `${mediaVerbs[media]}: ${scrubbed}` : mediaVerbs[media]);
}

function fileToolAction(verb: 'edit' | 'read', fields: Record<string, unknown>): string | null {
    const path = textField(fields, ['file_path', 'filePath', 'path', 'notebook_path', 'file']);
    const pattern = textField(fields, ['pattern', 'query', 'glob']);
    if (pattern) {
        const where = path ? basename(path) : null;
        return bounded(`search files for ${scrubPhrase(pattern)}${where ? ` in ${where}` : ''}`);
    }
    return path ? fileAction(verb, path) : null;
}

function fileAction(verb: string, path: string): string | null {
    const name = scrubPhrase(basename(path));
    return name ? bounded(`${verb} ${name}`) : null;
}

function toolAction(name: string, fields: Record<string, unknown>): string | null {
    const label = name
        .replace(/^mcp__/u, '')
        .replace(/__/gu, ' ')
        .trim();
    if (!label) {
        return null;
    }
    const args = Object.entries(fields)
        .filter(([key]) => !isSecretName(key))
        .filter(([, value]) => ['boolean', 'number', 'string'].includes(typeof value))
        .slice(0, 3)
        .map(([key, value]) => `${key}: ${scrubPhrase(String(value)).slice(0, 40)}`)
        .filter((arg) => !arg.endsWith(': '));
    return bounded([label, ...args].join(' '));
}

function basename(path: string): string {
    return path.replace(/\/+$/u, '').split('/').pop() ?? '';
}

function bounded(text: string): string | null {
    const line = text
        .replace(/\p{Cc}+/gu, ' ')
        .replace(/\s+/gu, ' ')
        .trim();
    if (line.length <= agentThoughtActionMaxLength) {
        return line.length > 0 ? line : null;
    }
    return (
        line
            .slice(0, agentThoughtActionMaxLength)
            .replace(/\s+\S*$/u, '')
            .trim() || null
    );
}

function inputFields(input: unknown): Record<string, unknown> {
    let value = input;
    if (typeof value === 'string') {
        try {
            value = JSON.parse(value);
        } catch {
            return {};
        }
    }
    return typeof value === 'object' && value !== null && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
}

function textField(fields: Record<string, unknown>, keys: string[]): string | null {
    for (const key of keys) {
        const value = fields[key];
        if (typeof value === 'string' && value.trim().length > 0) {
            return value.trim();
        }
    }
    return null;
}

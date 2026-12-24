import * as z from 'zod';

/**
 * What one execution-journal tool call was, read from its wire name: the one
 * classifier both the App's turn trace and the Computer's execution outline
 * use, so a call colors the same whether its turn was read in full or only
 * outlined. A sub-agent is known by what the runtime reported, never by name,
 * so callers set `subagent` themselves.
 */
export const executionToolKindSchema = z.enum([
    'compaction',
    'file-change',
    'file-edit',
    'file-read',
    'file-write',
    'generic',
    'image',
    'mcp',
    'message',
    'search',
    'shell',
    'subagent',
    'web',
]);

export type ExecutionToolKind = z.infer<typeof executionToolKindSchema>;

/**
 * A journal tool's kind from its wire name (`toolName`), case- and padding-insensitive.
 * Claude's text editor is one tool with a `command`, so its kind comes from the input.
 */
export function readExecutionToolKind(toolName: string, input?: unknown) {
    const normalized = toolName.trim().toLowerCase();
    if (normalized.startsWith('mcp__')) {
        return 'mcp' satisfies ExecutionToolKind;
    }
    if (normalized === 'str_replace_based_edit_tool') {
        return readEditorKind(input) satisfies ExecutionToolKind;
    }
    return (
        Object.hasOwn(toolKindsByName, normalized)
            ? (toolKindsByName[normalized] as ExecutionToolKind)
            : 'generic'
    ) satisfies ExecutionToolKind;
}

function readEditorKind(input: unknown) {
    const command =
        typeof input === 'object' && input !== null && 'command' in input ? input.command : null;
    if (command === 'view') {
        return 'file-read';
    }
    return command === 'create' ? 'file-write' : 'file-edit';
}

const toolKindsByName: Readonly<Record<string, ExecutionToolKind>> = {
    apply_patch: 'file-edit',
    bash: 'shell',
    browser: 'web',
    command: 'shell',
    compaction: 'compaction',
    filechange: 'file-change',
    edit: 'file-edit',
    exec: 'shell',
    glob: 'search',
    grep: 'search',
    image_edit: 'image',
    image_gen: 'image',
    image_to_video: 'image',
    message: 'message',
    multiedit: 'file-edit',
    read: 'file-read',
    reference_to_video: 'image',
    send_message: 'message',
    shell: 'shell',
    terminal: 'shell',
    view_image: 'file-read',
    web_fetch: 'web',
    web_search: 'web',
    webfetch: 'web',
    websearch: 'web',
    write: 'file-write',
    zsh: 'shell',
};

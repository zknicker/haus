import { type ShowcaseThought, type ShowcaseTool, tool } from './seed-task-showcase-steps.ts';

export const think = (at: number, seconds: number, title: string, body: string) =>
    ({ at, kind: 'reasoning', seconds, text: `**${title}**\n\n${body}` }) satisfies ShowcaseThought;

export const read = (at: number, path: string, output: string) =>
    tool(at, 1, editor, { command: 'view', path }, `read ${baseName(path)}`, output);

export const grep = (at: number, pattern: string, path: string, output: string) =>
    tool(at, 1, 'grep', { path, pattern }, `grep ${pattern}`, output);

export const edit = (at: number, path: string, oldText: string, newText: string) =>
    tool(
        at,
        1,
        editor,
        { command: 'str_replace', new_str: newText, old_str: oldText, path },
        `edit ${baseName(path)}`,
        'The file has been updated.'
    );

export const patch = (at: number, input: string) =>
    tool(at, 1, 'apply_patch', { input }, 'edit files', 'Done!');

export const shell = (
    at: number,
    seconds: number | null,
    command: string,
    output = '',
    description?: string
) =>
    tool(
        at,
        seconds,
        'bash',
        { command, ...(description ? { description } : {}) },
        command,
        output
    );

export const failedShell = (at: number, seconds: number, command: string, output: string) => ({
    ...tool(at, seconds, 'bash', { command }, command),
    error: { exit_code: 1, formatted_output: output },
});

export const webSearch = (at: number, seconds: number, query: string, output: string) =>
    tool(at, seconds, 'web_search', { query }, `search the web for ${query}`, output);

export const webFetch = (at: number, seconds: number, url: string, output: string) =>
    tool(at, seconds, 'web_fetch', { url }, `fetch ${new URL(url).hostname}`, output);

export const subagent = (
    at: number,
    seconds: number,
    label: string,
    children: readonly ShowcaseTool[],
    output: string
) => ({
    ...tool(at, seconds, 'Agent', { description: label }, label, output),
    children,
    subagent: label,
});

const editor = 'str_replace_based_edit_tool';

function baseName(path: string) {
    return path.split('/').at(-1) ?? path;
}

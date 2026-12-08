import {
    type AgentExecutionOutline,
    type AgentExecutionOutlineStep,
    type AgentTurnActivitySummary,
    type AgentTurnOperationCategory,
    type ExecutionJournalUploadRecord,
    type ExecutionJournalValue,
    readExecutionToolKind,
} from '@haus/api';

export interface ShowcaseTool {
    readonly at: number;
    readonly children?: readonly ShowcaseTool[];
    readonly error?: ExecutionJournalValue;
    readonly input: { readonly [key: string]: ExecutionJournalValue };
    readonly kind: 'tool';
    readonly label: string;
    readonly name: string;
    readonly output?: string;
    readonly seconds: number | null;
    readonly subagent?: string;
}

export interface ShowcaseThought {
    readonly at: number;
    readonly kind: 'reasoning';
    readonly seconds: number;
    readonly text: string;
}

export type ShowcaseStep = ShowcaseThought | ShowcaseTool;

export type ShowcaseEnd =
    | { readonly seconds: number; readonly status: 'completed' | 'interrupted' }
    | {
          readonly error: string;
          readonly failureKind: string;
          readonly seconds: number;
          readonly status: 'failed';
      }
    | { readonly status: 'running' };

export const think = (at: number, seconds: number, title: string, body: string) =>
    ({ at, kind: 'reasoning', seconds, text: `**${title}**\n\n${body}` }) satisfies ShowcaseThought;

export const read = (at: number, path: string, output: string) =>
    tool(at, 1, 'read', { file_path: path }, `read ${baseName(path)}`, output);

export const grep = (at: number, pattern: string, path: string, output: string) =>
    tool(at, 1, 'grep', { path, pattern }, `grep ${pattern}`, output);

export const edit = (at: number, path: string, oldText: string, newText: string) =>
    tool(
        at,
        1,
        'edit',
        { file_path: path, new_string: newText, old_string: oldText },
        `edit ${baseName(path)}`,
        'The file has been updated.'
    );

export const shell = (at: number, seconds: number | null, command: string, output = '') =>
    tool(at, seconds, 'bash', { command }, command, output);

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

export function journalRecords(input: {
    end: ShowcaseEnd;
    runId: string;
    startedAt: number;
    steps: readonly ShowcaseStep[];
}) {
    const at = (seconds: number) => new Date(input.startedAt + seconds * 1000).toISOString();
    const records: ExecutionJournalUploadRecord[] = [
        {
            document: { runId: input.runId, startedAt: at(0), status: 'running', tools: [] },
            type: 'open',
        },
    ];
    for (const [index, step] of input.steps.entries()) {
        if (step.kind === 'reasoning') {
            records.push({
                block: {
                    endedAt: at(step.at + step.seconds),
                    id: `thought_${index + 1}`,
                    startedAt: at(step.at),
                    text: step.text,
                },
                type: 'reasoning',
            });
            continue;
        }
        const id = `call_${index + 1}`;
        records.push(toolRecord(step, id, at, input.end));
        for (const [childIndex, child] of (step.children ?? []).entries()) {
            records.push(toolRecord(child, `${id}_${childIndex + 1}`, at, input.end, id));
        }
    }
    if (input.end.status !== 'running') {
        records.push({
            at: at(input.end.seconds),
            ...(input.end.status === 'failed' ? { error: input.end.error } : {}),
            status: input.end.status,
            type: 'finish',
        });
    }
    return records;
}

export function journalOutline(input: {
    end: Exclude<ShowcaseEnd, { status: 'running' }>;
    runId: string;
    startedAt: number;
    steps: readonly ShowcaseStep[];
}) {
    const steps = input.steps.flatMap((step, index) => {
        if (step.kind === 'reasoning') {
            const thought: AgentExecutionOutlineStep = {
                depth: 0,
                durationMs: step.seconds * 1000,
                id: `thought_${index + 1}`,
                kind: 'reasoning',
                label: 'Reasoning',
                startOffsetMs: step.at * 1000,
                status: 'completed',
            };
            return [thought];
        }
        const id = `call_${index + 1}`;
        const children = step.children ?? [];
        const failedChildren = children.filter((child) => child.error !== undefined).length;
        return [
            outlineTool(step, id, 0, input.end, step.subagent ? failedChildren : undefined),
            ...children.map((child, childIndex) =>
                outlineTool(child, `${id}_${childIndex + 1}`, 1, input.end, undefined, id)
            ),
        ];
    });
    const outline: AgentExecutionOutline = {
        durationMs: input.end.seconds * 1000,
        runId: input.runId,
        startedAt: new Date(input.startedAt).toISOString(),
        status: input.end.status,
        steps,
    };
    return outline;
}

export function turnActivity(steps: readonly ShowcaseStep[], end: ShowcaseEnd) {
    const counts = new Map<
        AgentTurnOperationCategory,
        { completed: number; failed: number; interrupted: number }
    >();
    for (const step of steps) {
        if (step.kind === 'tool') {
            const category = step.subagent ? 'delegating' : categoryOf(step.name);
            const count = counts.get(category) ?? { completed: 0, failed: 0, interrupted: 0 };
            const status = toolStatus(step, end);
            counts.set(category, {
                completed: count.completed + (status === 'completed' ? 1 : 0),
                failed: count.failed + (status === 'failed' ? 1 : 0),
                interrupted: count.interrupted + (status === 'interrupted' ? 1 : 0),
            });
        }
    }
    const activity: AgentTurnActivitySummary = {
        operations: [...counts].map(([category, count]) => ({ category, ...count })),
    };
    return activity;
}

export function tool(
    at: number,
    seconds: number | null,
    name: string,
    input: { readonly [key: string]: ExecutionJournalValue },
    label: string,
    output = ''
) {
    return { at, input, kind: 'tool', label, name, output, seconds } satisfies ShowcaseTool;
}

function toolRecord(
    step: ShowcaseTool,
    id: string,
    at: (seconds: number) => string,
    end: ShowcaseEnd,
    parentId?: string
) {
    const status = toolStatus(step, end);
    const endedAt = step.seconds === null ? null : at(step.at + step.seconds);
    const record: ExecutionJournalUploadRecord = {
        tool: {
            ...(endedAt ? { endedAt } : {}),
            ...(step.error === undefined ? {} : { error: step.error }),
            input: step.input,
            ...(endedAt && step.error === undefined ? { output: step.output ?? '' } : {}),
            ...(parentId ? { parentToolCallId: parentId } : {}),
            startedAt: at(step.at),
            status,
            ...(step.subagent && endedAt
                ? {
                      subagent: {
                          endedAt,
                          label: step.subagent,
                          startedAt: at(step.at),
                          status,
                          subagentType: 'general-purpose',
                      },
                  }
                : {}),
            toolCallId: id,
            toolName: step.name,
        },
        type: 'tool',
    };
    return record;
}

function outlineTool(
    step: ShowcaseTool,
    id: string,
    depth: number,
    end: ShowcaseEnd,
    failedChildren?: number,
    parentId?: string
) {
    const outlined: AgentExecutionOutlineStep = {
        depth,
        ...(step.seconds === null ? {} : { durationMs: step.seconds * 1000 }),
        id,
        kind: step.subagent ? 'subagent' : 'tool',
        label: step.label,
        ...(parentId ? { parentId } : {}),
        startOffsetMs: step.at * 1000,
        status: toolStatus(step, end),
        ...(step.subagent
            ? { subagent: { failedToolCount: failedChildren ?? 0, label: step.subagent } }
            : { toolKind: readExecutionToolKind(step.name) }),
    };
    return outlined;
}

function toolStatus(step: ShowcaseTool, end: ShowcaseEnd) {
    if (step.error !== undefined) {
        return 'failed';
    }
    if (step.seconds !== null) {
        return 'completed';
    }
    return end.status === 'running' ? 'running' : 'interrupted';
}

function categoryOf(name: string) {
    const categories: Record<string, AgentTurnOperationCategory> = {
        'file-edit': 'editing_files',
        'file-read': 'reading_files',
        'file-write': 'editing_files',
        search: 'reading_files',
        shell: 'running_command',
    };
    if (name === 'web_search') {
        return 'searching_web';
    }
    if (name === 'web_fetch') {
        return 'browsing';
    }
    return categories[readExecutionToolKind(name)] ?? 'using_tool';
}

function baseName(path: string) {
    return path.split('/').at(-1) ?? path;
}

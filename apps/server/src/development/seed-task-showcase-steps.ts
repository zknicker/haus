import {
    type AgentExecutionOutline,
    type AgentExecutionOutlineStep,
    type AgentTurnActivitySummary,
    type AgentTurnOperationCategory,
    type ExecutionJournalUploadRecord,
    type ExecutionJournalValue,
    readExecutionToolKind,
    readPatchFiles,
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
            const category = step.subagent ? 'delegating' : categoryOf(step);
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
    const fileCount = readPatchFiles(step.input.input).length;
    const outlined: AgentExecutionOutlineStep = {
        depth,
        ...(step.seconds === null ? {} : { durationMs: step.seconds * 1000 }),
        ...(fileCount > 1 ? { fileCount } : {}),
        id,
        kind: step.subagent ? 'subagent' : 'tool',
        label: step.label,
        ...(parentId ? { parentId } : {}),
        startOffsetMs: step.at * 1000,
        status: toolStatus(step, end),
        ...(step.subagent
            ? { subagent: { failedToolCount: failedChildren ?? 0, label: step.subagent } }
            : { toolKind: readExecutionToolKind(step.name, step.input) }),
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

function categoryOf({ input, name }: ShowcaseTool) {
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
    return categories[readExecutionToolKind(name, input)] ?? 'using_tool';
}

import {
    type AgentExecutionOutline,
    type AgentExecutionOutlineStep,
    type AgentExecutionOutlineStepKind,
    EXECUTION_OUTLINE_LABEL_MAX_CHARS,
    EXECUTION_OUTLINE_MAX_STEPS,
    type ExecutionJournalDocument,
    type ExecutionJournalTool,
    type ExecutionToolKind,
    isExecutionBookkeeping,
    readExecutionToolKind,
    readPatchFiles,
} from '@haus/api';
import { readShellCommand, unwrapShell } from '@haus/api/haus-cli-command';
import {
    type ComputerToolClassification,
    classifyShellCall,
    computerNativeToolActivityFixtures,
    computerSyntheticHarnessToolFixtures,
    isMcpName,
    knownToolCategory,
} from '../../activity/tool-activity.ts';
import { scrubCommandLine, scrubPhrase } from '../../thoughts/thought-action-scrub.ts';
import { describeToolAction } from '../../thoughts/thought-action.ts';

const maxDepth = 16;

export function outlineExecutionJournal(document: ExecutionJournalDocument) {
    const tree = readTree(document.tools);
    const drafts = [
        ...document.tools.map((tool) => draftTool(tool, tree)),
        ...(document.reasoning ?? []).map(
            (block) =>
                ({
                    depth: 0,
                    endMs: readTime(block.endedAt),
                    id: block.id,
                    kind: 'reasoning',
                    label: 'Reasoning',
                    startMs: readTime(block.startedAt) ?? Number.NaN,
                    status: block.endedAt ? 'completed' : document.status,
                }) satisfies Draft
        ),
    ].filter((draft) => Number.isFinite(draft.startMs));
    const origin = Math.min(readTime(document.startedAt) ?? Number.NaN, ...drafts.map(startOf));
    const runStart = Number.isFinite(origin) ? origin : Date.parse(document.startedAt);
    const ends = drafts.flatMap((draft) => [draft.startMs, draft.endMs ?? draft.startMs]);
    const runEnd = readTime(document.endedAt) ?? Math.max(runStart, ...ends);

    const kept = [...drafts]
        .sort((left, right) => left.depth - right.depth || left.startMs - right.startMs)
        .slice(0, EXECUTION_OUTLINE_MAX_STEPS)
        .sort((left, right) => left.startMs - right.startMs);
    const omitted = drafts.length - kept.length;
    return {
        durationMs: Math.max(0, Math.round(runEnd - runStart)),
        ...(omitted > 0 ? { omittedSteps: omitted } : {}),
        runId: document.runId,
        startedAt: new Date(runStart).toISOString(),
        status: document.status,
        steps: kept.map((draft) => toStep(draft, runStart)),
    } satisfies AgentExecutionOutline;
}

interface Draft {
    depth: number;
    endMs: number | null;
    failedToolCount?: number;
    fileCount?: number;
    id: string;
    kind: AgentExecutionOutlineStepKind;
    label: string;
    parentId?: string;
    startMs: number;
    status: AgentExecutionOutlineStep['status'];
    subagentLabel?: string;
    toolKind?: ExecutionToolKind;
}

interface Tree {
    readonly failedChildren: ReadonlyMap<string, number>;
    readonly parents: ReadonlyMap<string, string>;
}

function draftTool(tool: ExecutionJournalTool, tree: Tree) {
    const startMs = readTime(tool.startedAt) ?? Number.NaN;
    const endMs =
        readTime(tool.endedAt) ??
        (tool.durationMs === undefined ? null : startMs + tool.durationMs);
    const classification = classifyJournalTool(tool);
    const kind: AgentExecutionOutlineStepKind = tool.subagent
        ? 'subagent'
        : isBookkeeping(tool, classification)
          ? 'bookkeeping'
          : 'tool';
    const fileCount = kind === 'tool' ? countPatchFiles(tool) : 0;
    return {
        depth: readDepth(tool.toolCallId, tree),
        endMs,
        ...(fileCount > 1 ? { fileCount } : {}),
        id: tool.toolCallId,
        kind,
        label: describeJournalTool(tool, classification),
        ...(tool.parentToolCallId ? { parentId: tool.parentToolCallId } : {}),
        startMs,
        status: tool.status,
        ...(kind === 'tool' ? { toolKind: readExecutionToolKind(tool.toolName, tool.input) } : {}),
        ...(tool.subagent
            ? {
                  failedToolCount: tree.failedChildren.get(tool.toolCallId) ?? 0,
                  subagentLabel: clip(scrubPhrase(tool.subagent.label)),
              }
            : {}),
    } satisfies Draft;
}

function countPatchFiles({ input, toolName }: ExecutionJournalTool) {
    const patched = toolName.trim().toLowerCase() === 'apply_patch';
    return patched && typeof input === 'object' && input !== null && 'input' in input
        ? readPatchFiles(input.input).length
        : 0;
}

function toStep(draft: Draft, origin: number) {
    return {
        depth: draft.depth,
        ...(draft.endMs === null
            ? {}
            : { durationMs: Math.max(0, Math.round(draft.endMs - draft.startMs)) }),
        ...(draft.fileCount === undefined ? {} : { fileCount: draft.fileCount }),
        id: draft.id,
        kind: draft.kind,
        label: draft.label,
        ...(draft.parentId ? { parentId: draft.parentId } : {}),
        startOffsetMs: Math.max(0, Math.round(draft.startMs - origin)),
        status: draft.status,
        ...(draft.subagentLabel === undefined
            ? {}
            : {
                  subagent: {
                      failedToolCount: draft.failedToolCount ?? 0,
                      label: draft.subagentLabel,
                  },
              }),
        ...(draft.toolKind === undefined ? {} : { toolKind: draft.toolKind }),
    } satisfies AgentExecutionOutlineStep;
}

function isBookkeeping(tool: ExecutionJournalTool, classification: ComputerToolClassification) {
    if (classification.outcome === 'skip' && isSyntheticTool(tool.toolName)) {
        return true;
    }
    return (
        (tool.status === 'completed' || tool.status === 'running') &&
        isExecutionBookkeeping({ input: tool.input, toolName: tool.toolName })
    );
}

function isSyntheticTool(toolName: string) {
    return Object.hasOwn(computerSyntheticHarnessToolFixtures, toolName);
}

function classifyJournalTool(tool: ExecutionJournalTool) {
    const synthetic =
        computerSyntheticHarnessToolFixtures[
            tool.toolName as keyof typeof computerSyntheticHarnessToolFixtures
        ];
    if (synthetic) {
        return (
            synthetic === 'skip'
                ? { outcome: 'skip' }
                : { category: synthetic, outcome: 'activity' }
        ) satisfies ComputerToolClassification;
    }
    if (tool.subagent) {
        return { category: 'delegating', outcome: 'activity' } satisfies ComputerToolClassification;
    }
    if (isMcpName(tool.toolName) || isMcpName(tool.nativeName)) {
        return { category: 'using_tool', outcome: 'activity' } satisfies ComputerToolClassification;
    }
    const editor = editorCategories.get(readExecutionToolKind(tool.toolName, tool.input));
    if (editor && isTextEditor(tool)) {
        return { category: editor, outcome: 'activity' } satisfies ComputerToolClassification;
    }
    const known = Object.keys(computerNativeToolActivityFixtures)
        .map((runtimeId) => knownToolCategory(runtimeId, tool.toolName, tool.nativeName))
        .find((category) => category !== undefined);
    return classifyShellCall(known ?? 'using_tool', tool.input);
}

const editorCategories = new Map<ExecutionToolKind, 'editing_files' | 'reading_files'>([
    ['file-edit', 'editing_files'],
    ['file-read', 'reading_files'],
    ['file-write', 'editing_files'],
]);

function isTextEditor(tool: ExecutionJournalTool) {
    return tool.toolName === 'str_replace_based_edit_tool';
}

function describeJournalTool(
    tool: ExecutionJournalTool,
    classification: ComputerToolClassification
) {
    const command = isTextEditor(tool) ? null : readShellCommand(tool.input);
    if (command !== null) {
        const line = unwrapShell(command.trim()).split(/\r?\n|<</u)[0] ?? '';
        const scrubbed = scrubCommandLine(line);
        if (scrubbed.length > 0) {
            return clip(scrubbed);
        }
    }
    const described =
        classification.outcome === 'skip' || command !== null
            ? null
            : describeToolAction({
                  classification,
                  input: tool.input,
                  ...(tool.nativeName ? { nativeName: tool.nativeName } : {}),
                  toolName: tool.toolName,
              });
    const name = (tool.nativeName ?? tool.toolName).replace(/^mcp__/u, '').replaceAll('__', ' ');
    return clip(described ?? scrubPhrase(name));
}

function readTree(tools: readonly ExecutionJournalTool[]) {
    const failedChildren = new Map<string, number>();
    const parents = new Map<string, string>();
    for (const tool of tools) {
        if (tool.parentToolCallId) {
            parents.set(tool.toolCallId, tool.parentToolCallId);
            if (tool.status === 'failed') {
                failedChildren.set(
                    tool.parentToolCallId,
                    (failedChildren.get(tool.parentToolCallId) ?? 0) + 1
                );
            }
        }
    }
    return { failedChildren, parents } satisfies Tree;
}

function readDepth(toolCallId: string, tree: Tree) {
    let depth = 0;
    let parentId = tree.parents.get(toolCallId);
    while (parentId && depth < maxDepth) {
        depth += 1;
        parentId = tree.parents.get(parentId);
    }
    return depth;
}

function clip(text: string) {
    return text.length <= EXECUTION_OUTLINE_LABEL_MAX_CHARS
        ? text
        : `${text.slice(0, EXECUTION_OUTLINE_LABEL_MAX_CHARS - 1)}…`;
}

function readTime(value: string | undefined) {
    const time = value ? Date.parse(value) : Number.NaN;
    return Number.isNaN(time) ? null : time;
}

function startOf(draft: Draft) {
    return draft.startMs;
}

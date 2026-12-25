import { MicroLabel } from '../../components/micro-label.tsx';
import { TurnTraceNote } from './turn-trace-blocks.tsx';
import { TraceValue } from './turn-trace-code.tsx';
import type { TurnTraceError } from './turn-trace-error.ts';
import { TurnTraceToolBody } from './turn-trace-tool-bodies.tsx';
import type { TurnTraceTool } from './turn-trace-tool-model.ts';
import {
    clampTraceText,
    readFileDiff,
    readRecord,
    readShellOutput,
    readTraceSources,
    readTraceText,
    stableJson,
} from './turn-trace-values.ts';

export function TurnTraceCallBody({ tool }: { tool: TurnTraceTool }) {
    return (
        <>
            {tool.failure ? (
                <TraceErrorSection failure={readCallFailure(tool, tool.failure)} />
            ) : null}
            <TurnTraceToolBody tool={tool} />
            {tool.preliminary === undefined ? null : (
                <TraceValue label="Preliminary output" value={tool.preliminary} />
            )}
            {tool.interruption ? <TurnTraceNote>{tool.interruption}</TurnTraceNote> : null}
        </>
    );
}

export function TraceErrorSection({ failure }: { failure: TurnTraceError }) {
    return (
        <section className="grid min-w-0 gap-1">
            <MicroLabel>Error</MicroLabel>
            <TraceFailure failure={failure} />
        </section>
    );
}

export function TraceFailure({ failure }: { failure: TurnTraceError }) {
    return (
        <p className="text-danger text-sm break-words whitespace-pre-wrap" data-selectable-text="">
            {clampTraceText(failure.message).text}
            {failure.exitCode === null ? null : (
                <span className="text-muted tabular-nums">{` · exit code ${failure.exitCode}`}</span>
            )}
        </p>
    );
}

function readCallFailure(tool: TurnTraceTool, failure: TurnTraceError) {
    return (
        tool.kind === 'shell' && failure.exitCode !== null
            ? { exitCode: failure.exitCode, message: 'Command failed' }
            : failure
    ) satisfies TurnTraceError;
}

export function hasCallBody(tool: TurnTraceTool) {
    if (tool.failure || tool.interruption || tool.preliminary !== undefined) {
        return true;
    }
    return hasCallKindBody(tool);
}

function hasPatchBody({ patchFiles }: TurnTraceTool) {
    return patchFiles.length > 1 || patchFiles.some((file) => file.before !== file.after);
}

function hasCallKindBody(tool: TurnTraceTool) {
    switch (tool.kind) {
        case 'shell': {
            const shell = readShellOutput(tool.output);
            return Boolean(tool.command || shell.stdout || shell.stderr);
        }
        case 'file-write':
            return Boolean(tool.content);
        case 'file-edit':
            return tool.oldText !== null || tool.newText !== null || hasPatchBody(tool);
        case 'file-change':
            return readFileDiff(tool.output, tool.path) !== null;
        case 'file-read':
        case 'search':
            return Boolean(tool.pattern || readTraceText(tool.output));
        case 'web':
            return hasWebBody(tool);
        case 'image':
            return Boolean(tool.image?.prompt || tool.image?.file);
        case 'compaction':
            return hasCompactionBody(tool);
        case 'mcp':
            return true;
        default:
            return hasValue(tool.source.input) || hasValue(tool.output);
    }
}

function hasValue(value: unknown) {
    if (value === undefined || value === null) {
        return false;
    }
    const json = stableJson(value);
    return json !== null && json !== '{}' && json !== '[]' && json !== '""';
}

function hasCompactionBody({ output }: TurnTraceTool) {
    const { summary, tokensAfter, tokensBefore } = readRecord(output) ?? {};
    return Boolean(summary) || (hasValue(tokensAfter) && hasValue(tokensBefore));
}

function hasWebBody(tool: TurnTraceTool) {
    return Boolean(
        tool.query ||
        tool.url ||
        readTraceSources(tool.output).length > 0 ||
        readTraceText(tool.output)
    );
}

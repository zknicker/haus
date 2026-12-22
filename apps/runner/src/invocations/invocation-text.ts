import { type InvocationOutcome, type InvocationOutput, invocationOutcomeNotices } from '@haus/api';
import type { ToolOutcome, ToolResultContent } from '../run-context.ts';
import type { InvocationAnswer } from './invocation-client.ts';

export function invocationToolOutcome(answer: InvocationAnswer) {
    const { frame } = answer;
    const image = imageOf(frame.output);
    const text = invocationText(answer);
    const textPart: ToolResultContent = { text, type: 'text' };
    return {
        content: image ? [image, ...(text.length > 0 ? [textPart] : [])] : [textPart],
        invocation: frame.outcome,
        isError: !(frame.outcome === 'completed' && (frame.exitCode ?? 0) === 0),
    } satisfies ToolOutcome;
}

export function invocationText(answer: InvocationAnswer) {
    const { frame } = answer;
    const output = imageOf(frame.output) ? '' : invocationOutputText(frame.output);
    return [
        ...outcomeLines(frame.outcome, output, frame.exitCode, answer.timeoutMs),
        ...(frame.logPath ? [`Full output: ${frame.logPath}`] : []),
        ...(answer.timeoutNote ? [answer.timeoutNote] : []),
    ].join('\n');
}

export function invocationOutputText(output: InvocationOutput) {
    switch (output.kind) {
        case 'text':
            return output.text;
        case 'inline':
            return `The machine returned ${Buffer.from(output.base64, 'base64').byteLength} bytes of ${output.mediaType}.`;
        case 'attachment':
            return `The result arrived as attachment ${output.attachmentId} (${output.mediaType}, ${output.sizeBytes} bytes).`;
        default:
            return output satisfies never;
    }
}

function outcomeLines(
    outcome: InvocationOutcome,
    output: string,
    exitCode: number | undefined,
    timeoutMs: number
) {
    const body = output.length > 0 ? [output] : [];
    switch (outcome) {
        case 'completed':
            return (exitCode ?? 0) === 0 ? body : [...body, `Exit code: ${exitCode}`];
        case 'failed':
            return body.length > 0 ? body : ['The machine refused the operation.'];
        case 'timed-out':
            return [
                ...body,
                `Timed out after ${timeoutMs / 1000} s; the process group was killed.`,
            ];
        case 'cancelled':
            return [...body, 'Cancelled before it finished.'];
        case 'offline':
            return body.length > 0 ? body : [invocationOutcomeNotices.offline];
        case 'unknown':
            return [invocationOutcomeNotices.unknown];
        default:
            return outcome satisfies never;
    }
}

function imageOf(output: InvocationOutput) {
    return output.kind === 'inline' && output.mediaType.startsWith('image/')
        ? ({ data: output.base64, mimeType: output.mediaType, type: 'image' } as const)
        : null;
}

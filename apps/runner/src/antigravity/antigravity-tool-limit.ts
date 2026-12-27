import { StringDecoder } from 'node:string_decoder';
import { formatToolResultCut } from '@haus/agent-prompt';
import type { ToolOutcome } from '../run-context.ts';

const mostBytes = 10_000;
const keptEachEnd = 4900;

export function withinAntigravityLimit(outcome: ToolOutcome) {
    const texts = outcome.content.flatMap((part) => (part.type === 'text' ? [part.text] : []));
    const whole = Buffer.from(texts.join('\n'));
    if (whole.length <= mostBytes) {
        return outcome;
    }
    const start = new StringDecoder('utf8').write(whole.subarray(0, keptEachEnd));
    const tail = whole.subarray(-keptEachEnd);
    const end = tail.subarray(tail.findIndex((byte) => (byte & 0xc0) !== 0x80)).toString();
    const leftOut = whole.length - Buffer.byteLength(start) - Buffer.byteLength(end);
    const text = `${start}\n${formatToolResultCut(leftOut, mostBytes)}\n${end}`;
    const limited: ToolOutcome = {
        ...outcome,
        content: [{ text, type: 'text' }, ...outcome.content.filter(({ type }) => type !== 'text')],
    };
    return limited;
}

import { truncateTail } from '@haus/api/truncate';
import * as z from 'zod';
import type { ToolOutcome } from '../run-context.ts';

const keptOutput = { maxBytes: 60 * 1024, maxLines: 2200 };

export function withinOutputLimit(outcome: ToolOutcome) {
    const limited: ToolOutcome = {
        ...outcome,
        content: outcome.content.map((part) =>
            part.type === 'text' ? { ...part, text: tailOf(part.text) } : part
        ),
    };
    return limited;
}

function tailOf(text: string) {
    const kept = truncateTail(text, keptOutput);
    return kept.truncated
        ? `[Output truncated to its end: ${kept.totalLines - kept.outputLines} lines, ${kept.totalBytes - kept.outputBytes} bytes dropped]\n${kept.content}`
        : text;
}

const argsSchema = z.record(z.string(), z.unknown());
const typeSchema = z.object({ type: z.string() });

export function mendedArgs(args: unknown, properties: Record<string, unknown> | undefined) {
    const given = argsSchema.safeParse(args);
    return given.success
        ? Object.fromEntries(
              Object.entries(given.data).flatMap(([name, value]) =>
                  value === null ? [] : [[name, mended(value, properties?.[name])]]
              )
          )
        : args;
}

function mended(value: unknown, property: unknown) {
    const type = typeSchema.safeParse(property).data?.type;
    if (typeof value !== 'string') {
        return value;
    }
    if (type === 'integer' && /^\d+$/u.test(value)) {
        return Number(value);
    }
    return type === 'boolean' && (value === 'true' || value === 'false') ? value === 'true' : value;
}

import { mcpSummarySchema } from '@haus/api';

export function summarizeInstructions(instructions: unknown): string | null {
    if (typeof instructions !== 'string') {
        return null;
    }
    const firstLine = instructions
        .split('\n')
        .map((line) => line.trim())
        .find((line) => line.length > 0);
    if (!firstLine) {
        return null;
    }
    const parsed = mcpSummarySchema.safeParse(
        firstLine.length > 200 ? `${firstLine.slice(0, 199).trimEnd()}…` : firstLine
    );
    return parsed.success ? parsed.data : null;
}

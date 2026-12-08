import { AGENT_DESCRIPTION_MAX_LENGTH } from '@haus/api';
import type * as z from 'zod';

export function describeInvalidAgentProfileWrite(error: z.ZodError, fallback: string): string {
    const tooLong = error.issues.some(
        (issue) => issue.path[0] === 'description' && issue.code === 'too_big'
    );
    if (tooLong) {
        return agentDescriptionTooLongRefusal;
    }
    const style = error.issues.find(
        (issue) => issue.path[0] === 'conversationStyle' || issue.path[0] === 'signatureEmoji'
    );
    return style?.message ?? fallback;
}

export const agentDescriptionTooLongRefusal = `--description is limited to ${AGENT_DESCRIPTION_MAX_LENGTH} characters: write a one-or-two-sentence role line and put longer context in the standing brief.`;

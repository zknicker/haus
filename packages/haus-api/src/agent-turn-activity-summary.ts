import * as z from 'zod';

/**
 * What a settled turn counts. Mostly the semantic activity categories that are work;
 * `delegating` counts sub-agents, and `generating_image` / `generating_video` are turn-only:
 * a native image or video tool opens `using_tool` activity but counts here instead, because
 * the media is usually what the human asked for.
 */
export const agentTurnOperationCategorySchema = z.enum([
    'browsing',
    'checking_messages',
    'delegating',
    'editing_files',
    'generating_image',
    'generating_video',
    'reading_files',
    'running_command',
    'searching_web',
    'updating_instructions',
    'using_tool',
]);
export type AgentTurnOperationCategory = z.infer<typeof agentTurnOperationCategorySchema>;

export const agentTurnOperationCountSchema = z
    .object({
        category: agentTurnOperationCategorySchema,
        completed: z.number().int().nonnegative().safe(),
        failed: z.number().int().nonnegative().safe(),
        interrupted: z.number().int().nonnegative().safe(),
    })
    .strict()
    .refine((count) => count.completed + count.failed + count.interrupted > 0, {
        message: 'An operation count must include at least one settled operation.',
    });
export type AgentTurnOperationCount = z.infer<typeof agentTurnOperationCountSchema>;

/** Exact Computer-owned semantic operation totals for one settled turn. */
export const agentTurnActivitySummarySchema = z
    .object({
        operations: z
            .array(agentTurnOperationCountSchema)
            .max(agentTurnOperationCategorySchema.options.length),
    })
    .strict()
    .refine(
        (summary) =>
            new Set(summary.operations.map((operation) => operation.category)).size ===
            summary.operations.length,
        { message: 'Operation categories must be unique.' }
    );

export type AgentTurnActivitySummary = z.infer<typeof agentTurnActivitySummarySchema>;

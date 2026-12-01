import * as z from 'zod';
import { idSchema, timestampSchema } from './chat-contract-primitives.ts';

/** At most one memory tidy is queued per Agent in this window (ADR 0065). */
export const memoryTidyIntervalMs = 24 * 60 * 60 * 1000;

/**
 * What asked for a tidy: the Agent's session compacted (in a turn or while idle), or its
 * MEMORY.md first crossed the warning size.
 */
export const memoryTidyCauseSchema = z.enum(['compaction', 'memory-warning']);

export type MemoryTidyCause = z.infer<typeof memoryTidyCauseSchema>;

/**
 * A memory tidy run's attention (ADR 0065): a short run in its own throwaway session whose only
 * job is tidying the Agent's MEMORY.md and notes/. It carries no chat, sender, or body. `id` is
 * its inbox identity (`memory-tidy:<agentId>:<opaque id>`).
 */
export const memoryTidyAttentionSchema = z
    .object({ cause: memoryTidyCauseSchema, createdAt: timestampSchema, id: idSchema })
    .strict();

export type MemoryTidyAttention = z.infer<typeof memoryTidyAttentionSchema>;

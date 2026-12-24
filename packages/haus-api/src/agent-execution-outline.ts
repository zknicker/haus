import * as z from 'zod';
import { idSchema } from './chat.ts';
import { executionToolKindSchema } from './execution-tool-kind.ts';

const timestampSchema = z.iso.datetime({ offset: true });

/** The most steps one outline keeps; top-level steps are kept first. */
export const EXECUTION_OUTLINE_MAX_STEPS = 200;
/** The longest step or sub-agent label an outline keeps. */
export const EXECUTION_OUTLINE_LABEL_MAX_CHARS = 96;
/** The most runs one outlines request may name. */
export const EXECUTION_OUTLINES_MAX_RUNS = 50;

/**
 * What a step was: a tool call, Haus bookkeeping (a `haus` CLI call or harness
 * compaction), a model reasoning block, or a delegating call that ran a sub-agent.
 */
export const executionOutlineStepKindSchema = z.enum([
    'bookkeeping',
    'reasoning',
    'subagent',
    'tool',
]);

export type AgentExecutionOutlineStepKind = z.infer<typeof executionOutlineStepKindSchema>;

const executionOutlineStepSchema = z
    .object({
        depth: z.number().int().nonnegative().max(16),
        durationMs: z.number().int().nonnegative().safe().optional(),
        fileCount: z.number().int().min(2).safe().optional(),
        id: z.string().trim().min(1).max(256),
        kind: executionOutlineStepKindSchema,
        label: z.string().max(EXECUTION_OUTLINE_LABEL_MAX_CHARS),
        parentId: z.string().trim().min(1).max(256).optional(),
        startOffsetMs: z.number().int().nonnegative().safe(),
        status: z.enum(['completed', 'failed', 'interrupted', 'running']),
        subagent: z
            .object({
                failedToolCount: z.number().int().nonnegative().safe(),
                label: z.string().max(EXECUTION_OUTLINE_LABEL_MAX_CHARS),
            })
            .strict()
            .optional(),
        toolKind: executionToolKindSchema.optional(),
    })
    .strict()
    .refine((step) => (step.kind === 'tool') === (step.toolKind !== undefined), {
        message: 'Exactly the tool steps carry a toolKind.',
        path: ['toolKind'],
    });

export type AgentExecutionOutlineStep = z.infer<typeof executionOutlineStepSchema>;

export const agentExecutionOutlineSchema = z
    .object({
        /** From `startedAt` to the run's end, or to its latest evidence while it runs. */
        durationMs: z.number().int().nonnegative().safe(),
        /** Steps beyond {@link EXECUTION_OUTLINE_MAX_STEPS} that the outline left out. */
        omittedSteps: z.number().int().positive().safe().optional(),
        runId: idSchema,
        /** The run's earliest evidence: its recorded start, or an earlier step. */
        startedAt: timestampSchema,
        status: z.enum(['completed', 'failed', 'interrupted', 'running']),
        steps: z.array(executionOutlineStepSchema).max(EXECUTION_OUTLINE_MAX_STEPS),
    })
    .strict();

export type AgentExecutionOutline = z.infer<typeof agentExecutionOutlineSchema>;

/** One requested run's answer: its stored outline, or none yet. */
export const agentExecutionOutlineEntrySchema = z.discriminatedUnion('status', [
    z
        .object({
            outline: agentExecutionOutlineSchema,
            runId: idSchema,
            status: z.literal('available'),
        })
        .strict()
        .refine((value) => value.outline.runId === value.runId, {
            message: 'The execution outline must belong to its run.',
            path: ['outline', 'runId'],
        }),
    z.object({ runId: idSchema, status: z.literal('missing') }).strict(),
]);

export type AgentExecutionOutlineEntry = z.infer<typeof agentExecutionOutlineEntrySchema>;

const outlineRunIdsSchema = z
    .array(idSchema)
    .min(1)
    .max(EXECUTION_OUTLINES_MAX_RUNS)
    .refine((runIds) => new Set(runIds).size === runIds.length, {
        message: 'Run ids must be unique.',
    });

/** The hosted `agent.executionOutlines` query: Owner/Admin only, like the journal. */
export const agentExecutionOutlinesInputSchema = z
    .object({ agentId: idSchema, runIds: outlineRunIdsSchema, serverId: idSchema })
    .strict();

export type AgentExecutionOutlinesInput = z.infer<typeof agentExecutionOutlinesInputSchema>;

export const agentExecutionOutlinesSchema = z
    .object({
        outlines: z.array(agentExecutionOutlineEntrySchema).max(EXECUTION_OUTLINES_MAX_RUNS),
    })
    .strict();

export type AgentExecutionOutlines = z.infer<typeof agentExecutionOutlinesSchema>;

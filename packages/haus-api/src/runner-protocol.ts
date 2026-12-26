import * as z from 'zod';
import { agentActivityFrameSchema } from './agent-activity.ts';
import { agentContextReportSchema } from './agent-context.ts';
import { agentNoticeCommandSchema, agentStartCommandSchema } from './agent-delivery-frames.ts';
import {
    agentExecutionJournalAckSchema,
    agentExecutionJournalRecordsFrameSchema,
} from './agent-execution-journal-upload.ts';
import { agentReasoningEffortSchema } from './agent-execution.ts';
import { agentIdleCompactionReportSchema } from './agent-idle-compaction.ts';
import {
    invocationComputerTargetSchema,
    invocationOperationSchema,
    invocationOutcomeSchema,
    invocationOutputSchema,
    invocationTimeoutMs,
} from './agent-invocations.ts';
import {
    agentDeliveryAckSchema,
    agentNoticeAckSchema,
    agentRestartCommandSchema,
    agentRetireCommandSchema,
    agentTurnSummarySchema,
    runnerAgentResetCommandSchema,
    runnerTokenSchema,
} from './agent-runner.ts';
import { agentStopCommandSchema } from './agent-stop-commands.ts';
import { agentThoughtFrameSchema } from './agent-thought.ts';
import { idSchema } from './chat.ts';
import { computerRuntimeSchema } from './computer-inventory.ts';
import {
    runnerModelConnectionDownFrameSchemas,
    runnerModelConnectionUpFrameSchemas,
} from './model-connections.ts';
import { runnerTurnSpanFrameSchema } from './runner-turn-span.ts';

export const runnerSocketPath = '/runner/attachment';

/**
 * What a runner says it understands beyond the frames every runner reads. A deploy can bring an
 * older runner back against a newer Server, which then sends that runner nothing it did not name:
 * `turn-cut` is a start that continues a cut turn, `invocation-started` a call whose timeout counts
 * from its start, and `antigravity-login` Google's sign-in and the connections it makes.
 */
export const runnerFeatures = ['antigravity-login', 'invocation-started', 'turn-cut'] as const;

export type RunnerFeature = (typeof runnerFeatures)[number];

/** Unknown fields are ignored, so a newer runner still attaches to this Server. */
export const runnerHelloSchema = z.object({
    /** The runner is already being replaced: it finishes the runs it holds and takes no new ones. */
    draining: z.literal(true).optional(),
    token: z.string().min(32).max(512),
    type: z.literal('runner-hello'),
    understands: z.array(z.string().min(1).max(64)).max(50).default([]),
});

export type RunnerHello = z.infer<typeof runnerHelloSchema>;

export const runnerHelloAcceptedSchema = z
    .object({ type: z.literal('runner-hello-accepted') })
    .strict();

export const runnerStartFrameSchema = z
    .object({
        /** The effort frozen onto the run; absent launches at the model's default. */
        reasoningEffort: agentReasoningEffortSchema.optional(),
        /** The connection the Server chose for this run; null when the Agent's provider has none. */
        modelConnectionId: idSchema.nullable(),
        runCredential: runnerTokenSchema,
        /** The Server the Agent belongs to; one runner serves every Server of a deployment. */
        serverId: idSchema,
        /** How the Agent's session last reset, applied once when the runner first sees its generation. */
        sessionResetKind: z.enum(['full', 'session']),
        start: agentStartCommandSchema,
        type: z.literal('runner-start'),
    })
    .strict();

export type RunnerStartFrame = z.infer<typeof runnerStartFrameSchema>;

/** The Servers whose Agents may idle-compact; each Agent follows its own Server. */
export const runnerRuntimeSettingsFrameSchema = z
    .object({
        idleCompactionServerIds: z.array(idSchema).max(10_000),
        type: z.literal('runner-runtime-settings'),
    })
    .strict();

export type RunnerRuntimeSettingsFrame = z.infer<typeof runnerRuntimeSettingsFrameSchema>;

export const dispatchKeySchema = z
    .object({
        runId: idSchema,
        seq: z.number().int().nonnegative(),
        toolCallId: z.string().trim().min(1).max(256),
    })
    .strict();

export type DispatchKey = z.infer<typeof dispatchKeySchema>;

export const invocationRequestFrameSchema = z
    .object({
        ...dispatchKeySchema.shape,
        agentId: idSchema,
        /** The call's `computer` field as the model wrote it; absent runs on the Agent's Machine. */
        computer: invocationComputerTargetSchema.optional(),
        operation: invocationOperationSchema,
        /** The run's session generation; the Computer refuses one older than the session's archive. */
        sessionGeneration: z.number().int().positive(),
        timeoutMs: z.number().int().positive().max(invocationTimeoutMs.max).optional(),
        type: z.literal('invocation-request'),
    })
    .strict();

export type InvocationRequestFrame = z.infer<typeof invocationRequestFrameSchema>;

export const invocationResultFrameSchema = z
    .object({
        ...dispatchKeySchema.shape,
        agentId: idSchema,
        exitCode: z.number().int().optional(),
        invocationId: idSchema.optional(),
        logPath: z.string().min(1).max(4096).optional(),
        outcome: invocationOutcomeSchema,
        output: invocationOutputSchema,
        truncated: z.boolean(),
        type: z.literal('invocation-result'),
    })
    .strict();

export type InvocationResultFrame = z.infer<typeof invocationResultFrameSchema>;

/** The Computer started the invocation, so the runner counts its timeout from here. */
export const invocationStartedFrameSchema = z
    .object({
        ...dispatchKeySchema.shape,
        agentId: idSchema,
        type: z.literal('invocation-started'),
    })
    .strict();

export type InvocationStartedFrame = z.infer<typeof invocationStartedFrameSchema>;

export const invocationCancelFrameSchema = z
    .object({ ...dispatchKeySchema.shape, agentId: idSchema, type: z.literal('invocation-cancel') })
    .strict();

export const runnerInventoryFrameSchema = z
    .object({
        harnesses: z
            .array(z.enum(['claude-agent-sdk', 'codex-app-server', 'antigravity', 'pi-durable']))
            .max(4),
        /** The curated models the runner serves, one runtime per model family. */
        runtimes: z.array(computerRuntimeSchema).max(10),
        type: z.literal('runner-inventory'),
    })
    .strict();

export type RunnerInventoryFrame = z.infer<typeof runnerInventoryFrameSchema>;

/** The runner is being replaced: it finishes the runs it holds and takes no new ones. */
export const runnerDrainingFrameSchema = z.object({ type: z.literal('runner-draining') }).strict();

export const runnerDownFrameSchema = z.union([
    runnerHelloAcceptedSchema,
    runnerStartFrameSchema,
    agentNoticeCommandSchema,
    agentStopCommandSchema,
    agentRestartCommandSchema,
    runnerAgentResetCommandSchema,
    agentRetireCommandSchema,
    agentExecutionJournalAckSchema,
    invocationStartedFrameSchema,
    invocationResultFrameSchema,
    runnerRuntimeSettingsFrameSchema,
    ...runnerModelConnectionDownFrameSchemas,
]);

export type RunnerDownFrame = z.infer<typeof runnerDownFrameSchema>;

export const runnerUpFrameSchema = z.union([
    runnerHelloSchema,
    runnerInventoryFrameSchema,
    runnerDrainingFrameSchema,
    agentDeliveryAckSchema,
    agentNoticeAckSchema,
    agentTurnSummarySchema,
    agentActivityFrameSchema,
    agentThoughtFrameSchema,
    agentExecutionJournalRecordsFrameSchema,
    agentIdleCompactionReportSchema,
    agentContextReportSchema,
    invocationRequestFrameSchema,
    invocationCancelFrameSchema,
    runnerTurnSpanFrameSchema,
    ...runnerModelConnectionUpFrameSchemas,
]);

export type RunnerUpFrame = z.infer<typeof runnerUpFrameSchema>;

export function dispatchIdOf(key: DispatchKey) {
    return `${key.runId}:${key.toolCallId}:${key.seq}`;
}

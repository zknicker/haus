import * as z from 'zod';
import {
    processExitAckSchema,
    processKillOperationSchema,
    processReadOperationSchema,
    sessionArchiveCommandSchema,
} from './agent-processes.ts';
import { idSchema } from './chat-contract-primitives.ts';
import { desktopRefusalSchema, screenRefusalSchema } from './computer-use.ts';
import { repoCheckoutFoundSchema, repoCheckoutOperationSchema } from './repos.ts';

/**
 * A machine tool call's optional `computer` field: a Computer id or a unique
 * name, sent as the model wrote it. Only the Server resolves it;
 * a call without one runs on the Agent's Machine.
 */
export const invocationComputerTargetSchema = z.string().trim().min(1).max(200);

/**
 * Why the Server or the Computer refused an invocation, kept in the ledger so
 * a replay re-renders the same text. `not-found` names no Computer on the
 * Server, `no-access` is the Computer's Agent access list, `moved` is a call
 * that names no Computer from a run started before the Agent's Machine changed,
 * `desktop-busy` is another session's desktop lease,
 * `task-machine-only` is retained for historical ledger rows (active Tasks can now target Shared Computers), and the rest
 * are the computer use causes of `desktop` calls.
 */
export const invocationRefusalSchema = z.enum([
    'not-found',
    'no-access',
    'moved',
    'desktop-busy',
    'task-machine-only',
    ...desktopRefusalSchema.options,
]);
export type InvocationRefusal = z.infer<typeof invocationRefusalSchema>;

/** Every invocation frame stays under this size; larger bytes move as attachment references. */
export const invocationFrameMaxBytes = 1024 * 1024;

/** Bytes up to this size ride a frame as base64, which keeps the frame under `invocationFrameMaxBytes`. */
export const invocationInlineBytesMax = 700 * 1024;

export const invocationOperationKindSchema = z.enum([
    'bash',
    'edit',
    'view-image',
    'file-read',
    'file-write',
    'browser',
    'desktop',
    'repo-checkout',
    'process-read',
    'process-kill',
]);
export type InvocationOperationKind = z.infer<typeof invocationOperationKindSchema>;

export const invocationTimeoutMs = { default: 120_000, max: 600_000 } as const;

/** Past its timeout plus this grace, counted from its start, the Server settles an invocation `unknown`. */
export const invocationGraceMs = 30_000;

/** An `invoke` its Computer has not accepted in this time, or a waiting one whose Computer is gone, is `unknown`. */
export const invocationAcceptBoundMs = 60_000;

/** The longest an accepted invocation waits for its turn: three of the longest commands ahead of it. */
export const invocationQueueBoundMs = 3 * invocationTimeoutMs.max;

/** The runner waits this much past the Server's window, so the Server decides `unknown` first. */
export const invocationRunnerMarginMs = 5000;

/** Bytes that would push a frame past the limit, streamed through the attachment upload. */
export const invocationPayloadReferenceSchema = z
    .object({
        attachmentId: idSchema,
        kind: z.literal('attachment'),
        mediaType: z.string().trim().min(1).max(255),
        sha256: z.string().regex(/^[0-9a-f]{64}$/u),
        sizeBytes: z.number().int().positive(),
    })
    .strict();
export type InvocationPayloadReference = z.infer<typeof invocationPayloadReferenceSchema>;

export const invocationInlineBytesSchema = z
    .object({
        base64: z.base64(),
        kind: z.literal('inline'),
        mediaType: z.string().trim().min(1).max(255),
    })
    .strict();
export type InvocationInlineBytes = z.infer<typeof invocationInlineBytesSchema>;

export const invocationBytesSchema = z.discriminatedUnion('kind', [
    invocationInlineBytesSchema,
    invocationPayloadReferenceSchema,
]);
export type InvocationBytes = z.infer<typeof invocationBytesSchema>;

const machinePathSchema = z.string().trim().min(1).max(4096);

/** Anthropic's text editor input, kept in the shape Claude models are trained on. */
export const editorCommandSchema = z.discriminatedUnion('command', [
    z
        .object({
            command: z.literal('view'),
            path: machinePathSchema,
            view_range: z.tuple([z.number().int().min(1), z.number().int().min(-1)]).optional(),
        })
        .strict(),
    z
        .object({
            command: z.literal('create'),
            file_text: z.string(),
            path: machinePathSchema,
        })
        .strict(),
    z
        .object({
            command: z.literal('str_replace'),
            new_str: z.string(),
            old_str: z.string().min(1),
            path: machinePathSchema,
        })
        .strict(),
    z
        .object({
            command: z.literal('insert'),
            insert_line: z.number().int().min(0),
            new_str: z.string(),
            path: machinePathSchema,
        })
        .strict(),
]);
export type EditorCommand = z.infer<typeof editorCommandSchema>;

/** One patch in OpenAI Codex's `apply_patch` grammar, the shape GPT models are trained on. */
export const patchCommandSchema = z
    .object({
        command: z.literal('apply_patch'),
        cwd: machinePathSchema.optional(),
        input: z.string().min(1).max(262_144),
    })
    .strict();
export type PatchCommand = z.infer<typeof patchCommandSchema>;

export const invocationEditSchema = z.discriminatedUnion('command', [
    ...editorCommandSchema.options,
    patchCommandSchema,
]);
export type InvocationEdit = z.infer<typeof invocationEditSchema>;

/**
 * One machine operation. `repo-checkout` is `haus repo checkout`
 * (`repoCheckoutOperationSchema`).
 */
export const invocationOperationSchema = z.discriminatedUnion('kind', [
    z
        .object({
            background: z.literal(true).optional(),
            command: z.string().min(1).max(262_144),
            cwd: machinePathSchema.optional(),
            kind: z.literal('bash'),
        })
        .strict(),
    z.object({ edit: invocationEditSchema, kind: z.literal('edit') }).strict(),
    z.object({ kind: z.literal('view-image'), path: machinePathSchema }).strict(),
    z
        .object({
            kind: z.literal('file-read'),
            maxBytes: z.number().int().positive(),
            path: machinePathSchema,
        })
        .strict(),
    z
        .object({
            bytes: invocationBytesSchema,
            kind: z.literal('file-write'),
            mode: z.number().int().min(0).max(0o777),
            path: machinePathSchema,
        })
        .strict(),
    z
        .object({
            args: z.array(z.string().max(32_768)).min(1).max(100),
            kind: z.literal('browser'),
        })
        .strict(),
    z
        .object({
            args: z.array(z.string().max(32_768)).min(1).max(100),
            kind: z.literal('desktop'),
        })
        .strict(),
    repoCheckoutOperationSchema,
    processReadOperationSchema,
    processKillOperationSchema,
]);
export type InvocationOperation = z.infer<typeof invocationOperationSchema>;

/** Outcomes a machine reports. `offline` is never one: the Server answers it without sending `invoke`. */
export const machineInvocationOutcomeSchema = z.enum([
    'completed',
    'failed',
    'timed-out',
    'cancelled',
    'unknown',
]);
export type MachineInvocationOutcome = z.infer<typeof machineInvocationOutcomeSchema>;

export const invocationOutcomeSchema = z.enum([
    ...machineInvocationOutcomeSchema.options,
    'offline',
]);
export type InvocationOutcome = z.infer<typeof invocationOutcomeSchema>;

export const invocationOutcomeNotices = {
    offline: 'The machine is offline. Nothing ran. `haus` and `execute` still work.',
    unknown:
        'The machine lost this command before it reported a result. It may or may not have run; check its effects before running it again.',
} as const satisfies Partial<Record<InvocationOutcome, string>>;

export const invocationOutputSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('text'), text: z.string() }).strict(),
    invocationInlineBytesSchema,
    invocationPayloadReferenceSchema,
]);
export type InvocationOutput = z.infer<typeof invocationOutputSchema>;

export const invokeCommandSchema = z
    .object({
        agentId: idSchema,
        invocationId: idSchema,
        notAfter: z.iso.datetime({ offset: true }),
        operation: invocationOperationSchema,
        runId: idSchema,
        sessionGeneration: z.number().int().positive(),
        /** The repo a Task started in. Its operations start in that repo's worktree. */
        startRepo: z.string().min(1).nullable(),
        timeoutMs: z.number().int().positive().max(invocationTimeoutMs.max),
        type: z.literal('invoke'),
    })
    .strict();
export type InvokeCommand = z.infer<typeof invokeCommandSchema>;

export const invokeCancelCommandSchema = z
    .object({
        dropIfNotStarted: z.literal(true).optional(),
        invocationId: idSchema,
        type: z.literal('invoke-cancel'),
    })
    .strict();
export type InvokeCancelCommand = z.infer<typeof invokeCancelCommandSchema>;

export const invokeResultAckSchema = z
    .object({ invocationId: idSchema, type: z.literal('invoke-result-ack') })
    .strict();
export type InvokeResultAck = z.infer<typeof invokeResultAckSchema>;

export const invocationCommandSchemas = [
    invokeCommandSchema,
    invokeCancelCommandSchema,
    invokeResultAckSchema,
    processExitAckSchema,
    sessionArchiveCommandSchema,
] as const;

export const invokeAcceptedSchema = z
    .object({ invocationId: idSchema, type: z.literal('invoke-accepted') })
    .strict();
export type InvokeAccepted = z.infer<typeof invokeAcceptedSchema>;

/** The operation left its queue and runs now, so its timeout counts from here. */
export const invokeStartedSchema = z
    .object({ invocationId: idSchema, type: z.literal('invoke-started') })
    .strict();
export type InvokeStarted = z.infer<typeof invokeStartedSchema>;

export const invokeResultSchema = z
    .object({
        exitCode: z.number().int().optional(),
        invocationId: idSchema,
        logPath: z.string().min(1).max(4096).optional(),
        outcome: machineInvocationOutcomeSchema,
        output: invocationOutputSchema,
        /** A `desktop` command the screen preflight refused; the Server writes the text the Agent sees. */
        refusal: screenRefusalSchema.optional(),
        /** A `clone` checkout's clone, made or reused; the Server records it as this Computer's `haus-clone` folder. */
        repoClone: repoCheckoutFoundSchema.optional(),
        truncated: z.boolean(),
        type: z.literal('invoke-result'),
    })
    .strict();
export type InvokeResult = z.infer<typeof invokeResultSchema>;

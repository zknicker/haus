import * as z from 'zod';
import { idSchema, timestampSchema } from './chat-contract-primitives.ts';
import { repoFolderPathSchema, repoNameSchema } from './repos.ts';
import { taskShortIdSchema } from './task-short-id.ts';

export const workspaceAppSchema = z.enum([
    'cursor',
    'finder',
    'ghostty',
    'terminal',
    'vscode',
    'warp',
    'xcode',
    'zed',
]);

export const workspaceCommandSourceSchema = z.enum([
    'claude-launch',
    'codex-environment',
    'conductor',
]);

export const workspaceCommandSchema = z
    .object({
        command: z.string().min(1).max(4000),
        id: z.string().min(1).max(200),
        name: z.string().min(1).max(200),
        source: workspaceCommandSourceSchema,
    })
    .strict();

export const workspaceSetupSchema = z.discriminatedUnion('state', [
    z.object({ state: z.literal('none') }).strict(),
    z.object({ command: z.string().min(1).max(4000), state: z.literal('not-run') }).strict(),
    z.object({ startedAt: timestampSchema, state: z.literal('running') }).strict(),
    z.object({ endedAt: timestampSchema, state: z.literal('done') }).strict(),
    z
        .object({
            endedAt: timestampSchema,
            exitCode: z.number().int().nullable(),
            state: z.literal('failed'),
            tail: z.string().max(8000),
        })
        .strict(),
]);

const portSchema = z.number().int().min(1).max(65_535);

const processHolder = {
    command: z.string().min(1).max(200),
    pid: z.number().int().positive(),
};

export const workspacePortTakenSchema = z
    .object({
        holder: z
            .object({ ...processHolder, agentId: idSchema.nullable() })
            .strict()
            .nullable(),
        port: portSchema,
    })
    .strict();

export const workspaceRunSchema = z
    .object({
        commandId: z.string().min(1).max(200),
        endedAt: timestampSchema.nullable(),
        exitCode: z.number().int().nullable(),
        id: idSchema,
        name: z.string().min(1).max(200),
        ports: z.array(portSchema).max(20),
        portTaken: workspacePortTakenSchema.nullable(),
        repository: repoNameSchema,
        startedAt: timestampSchema,
        state: z.enum(['exited', 'running', 'starting', 'stopping']),
        url: z.url().nullable(),
    })
    .strict();

export const workspaceCheckoutSchema = z
    .object({
        additions: z.number().int().nonnegative(),
        baseRef: z.string().min(1).nullable(),
        branch: z.string().min(1).nullable(),
        changedFiles: z.number().int().nonnegative(),
        commands: z.array(workspaceCommandSchema).max(50),
        deletions: z.number().int().nonnegative(),
        path: repoFolderPathSchema,
        portBase: z.number().int().min(1024).max(65_535),
        problems: z.array(z.string().min(1).max(500)).max(3),
        repository: repoNameSchema,
        setup: workspaceSetupSchema,
        uncommitted: z.boolean(),
    })
    .strict();

export const taskWorkspaceSchema = z
    .object({
        apps: z.array(workspaceAppSchema),
        checkouts: z.array(workspaceCheckoutSchema).max(20),
        runs: z.array(workspaceRunSchema).max(50),
    })
    .strict();

const agentScope = { agentId: idSchema };
const checkoutScope = { ...agentScope, repository: repoNameSchema };

export const taskWorkspaceOperationSchema = z.discriminatedUnion('kind', [
    z.object({ ...agentScope, kind: z.literal('read') }).strict(),
    z.object({ ...checkoutScope, app: workspaceAppSchema, kind: z.literal('open') }).strict(),
    z.object({ ...checkoutScope, kind: z.literal('files'), query: z.string().max(200) }).strict(),
    z.object({ ...checkoutScope, kind: z.literal('setup') }).strict(),
    z
        .object({
            ...checkoutScope,
            commandId: z.string().min(1).max(200),
            kind: z.literal('run'),
        })
        .strict(),
    z.object({ ...agentScope, kind: z.literal('stop'), runId: idSchema }).strict(),
    z.object({ ...agentScope, kind: z.literal('output'), runId: idSchema }).strict(),
]);

export const taskWorkspaceAnswerSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('read'), workspace: taskWorkspaceSchema }).strict(),
    z.object({ kind: z.literal('open') }).strict(),
    z
        .object({ kind: z.literal('files'), paths: z.array(z.string().min(1).max(4096)).max(50) })
        .strict(),
    z.object({ kind: z.literal('setup') }).strict(),
    z.object({ kind: z.literal('run'), run: workspaceRunSchema }).strict(),
    z.object({ kind: z.literal('stop') }).strict(),
    z.object({ kind: z.literal('output'), text: z.string().max(200_000) }).strict(),
    z.object({ error: z.string().trim().min(1).max(500), kind: z.literal('failed') }).strict(),
]);

export const taskWorkspaceRequestSchema = z
    .object({
        operation: taskWorkspaceOperationSchema,
        requestId: idSchema,
        type: z.literal('task-workspace-request'),
    })
    .strict();

export const taskWorkspaceResultSchema = z
    .object({
        answer: taskWorkspaceAnswerSchema,
        requestId: idSchema,
        type: z.literal('task-workspace-result'),
    })
    .strict();

export const taskWorkspaceChangedSchema = z
    .object({ agentId: idSchema, type: z.literal('task-workspace-changed') })
    .strict();

export const taskWorkspaceInputSchema = z.object({ serverId: idSchema, taskId: idSchema }).strict();

export const taskWorkspaceOpenInputSchema = taskWorkspaceInputSchema
    .extend({ app: workspaceAppSchema, repository: repoNameSchema })
    .strict();

export const taskWorkspaceFilesInputSchema = taskWorkspaceInputSchema
    .extend({ query: z.string().max(200), repository: repoNameSchema })
    .strict();

export const taskWorkspaceSetupInputSchema = taskWorkspaceInputSchema
    .extend({ repository: repoNameSchema })
    .strict();

export const taskWorkspaceRunInputSchema = taskWorkspaceInputSchema
    .extend({ commandId: z.string().min(1).max(200), repository: repoNameSchema })
    .strict();

export const taskWorkspaceRunRefInputSchema = taskWorkspaceInputSchema
    .extend({ runId: idSchema })
    .strict();

export const workspacePortHolderViewSchema = z.discriminatedUnion('kind', [
    z
        .object({
            kind: z.literal('task'),
            shortId: taskShortIdSchema,
            taskId: idSchema,
            title: z.string().min(1),
        })
        .strict(),
    z.object({ ...processHolder, kind: z.literal('process') }).strict(),
]);

export const workspaceRunViewSchema = workspaceRunSchema
    .extend({
        portTaken: z
            .object({ holder: workspacePortHolderViewSchema.nullable(), port: portSchema })
            .strict()
            .nullable(),
    })
    .strict();

export const taskWorkspaceRunResultSchema = z.object({ run: workspaceRunViewSchema }).strict();

export const taskWorkspaceFilesResultSchema = z
    .object({ paths: z.array(z.string().min(1).max(4096)).max(50) })
    .strict();

export const taskWorkspaceOutputResultSchema = z.object({ text: z.string().max(200_000) }).strict();

export const taskWorkspaceDoneSchema = z.object({ done: z.literal(true) }).strict();

export const taskWorkspaceViewSchema = z.discriminatedUnion('state', [
    z
        .object({
            canOpen: z.boolean(),
            canRun: z.boolean(),
            computerId: idSchema,
            repository: repoNameSchema.nullable(),
            state: z.literal('ready'),
            workspace: taskWorkspaceSchema
                .extend({ runs: z.array(workspaceRunViewSchema).max(50) })
                .strict(),
        })
        .strict(),
    z
        .object({
            repository: repoNameSchema.nullable(),
            state: z.enum(['no-repo', 'offline', 'outdated']),
        })
        .strict(),
]);

export const taskWorkspaceChangedEventSchema = z
    .object({ serverId: idSchema, taskId: idSchema })
    .strict();

export type TaskWorkspace = z.infer<typeof taskWorkspaceSchema>;
export type TaskWorkspaceAnswer = z.infer<typeof taskWorkspaceAnswerSchema>;
export type TaskWorkspaceChanged = z.infer<typeof taskWorkspaceChangedSchema>;
export type TaskWorkspaceChangedEvent = z.infer<typeof taskWorkspaceChangedEventSchema>;
export type TaskWorkspaceOperation = z.infer<typeof taskWorkspaceOperationSchema>;
export type TaskWorkspaceRequest = z.infer<typeof taskWorkspaceRequestSchema>;
export type TaskWorkspaceResult = z.infer<typeof taskWorkspaceResultSchema>;
export type TaskWorkspaceView = z.infer<typeof taskWorkspaceViewSchema>;
export type WorkspaceApp = z.infer<typeof workspaceAppSchema>;
export type WorkspaceCheckout = z.infer<typeof workspaceCheckoutSchema>;
export type WorkspaceCommand = z.infer<typeof workspaceCommandSchema>;
export type WorkspacePortTaken = z.infer<typeof workspacePortTakenSchema>;
export type WorkspaceRun = z.infer<typeof workspaceRunSchema>;
export type WorkspaceRunView = z.infer<typeof workspaceRunViewSchema>;
export type WorkspaceSetup = z.infer<typeof workspaceSetupSchema>;

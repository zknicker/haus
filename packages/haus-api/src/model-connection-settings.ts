import * as z from 'zod';
import { googleSignInLinkSchema } from './antigravity-login.ts';
import { idSchema, timestampSchema } from './chat-contract-primitives.ts';
import { computerRuntimeSchema } from './computer-inventory.ts';
import {
    credentialFitsProvider,
    isPastedCredential,
    modelConnectionAuthKindSchema,
    modelConnectionCapacityWindowSchema,
    modelConnectionCredentialSchema,
    modelConnectionLabelSchema,
    modelConnectionStatusSchema,
    modelPlanProviderSchema,
    modelProviderSchema,
} from './model-connections.ts';

/** One connection as Settings shows it: never a credential, nor any hint of one. */
export const modelConnectionSchema = z
    .object({
        authKind: modelConnectionAuthKindSchema,
        /** The plan's capacity windows that have not reset yet, or null when the runner has not read them in the last 6 hours. */
        capacity: z.array(modelConnectionCapacityWindowSchema).nullable(),
        /** Off leaves the connection stored but out of resolution and out of the runner's snapshot. */
        enabled: z.boolean(),
        id: idSchema,
        isDefault: z.boolean(),
        label: modelConnectionLabelSchema,
        position: z.number().int().nonnegative(),
        provider: modelProviderSchema,
        status: modelConnectionStatusSchema,
        statusDetail: z.string().nullable(),
        updatedAt: timestampSchema,
        webSearch: z.boolean(),
    })
    .strict();
export type ModelConnection = z.infer<typeof modelConnectionSchema>;

export const modelConnectionListSchema = z
    .object({ connections: z.array(modelConnectionSchema) })
    .strict();
export type ModelConnectionList = z.infer<typeof modelConnectionListSchema>;

/** The connections read, with the Server's Agent loop so the App warns about a missing connection only where one is used. */
export const modelConnectionsReadSchema = modelConnectionListSchema
    .extend({
        /** The runner's model catalog; null on the Computer loop or before the runner reports. */
        runnerModels: z.array(computerRuntimeSchema).nullable(),
    })
    .strict();
export type ModelConnectionsRead = z.infer<typeof modelConnectionsReadSchema>;

export const modelConnectionListInputSchema = z.object({ serverId: idSchema }).strict();

/** A pasted setup-token or API key. Plans arrive only through sign-in. */
export const modelConnectionAddInputSchema = z
    .object({
        credential: modelConnectionCredentialSchema,
        label: modelConnectionLabelSchema,
        provider: modelProviderSchema,
        serverId: idSchema,
    })
    .strict()
    .refine(
        (input) =>
            isPastedCredential(input.credential) &&
            credentialFitsProvider(input.provider, input.credential),
        { message: 'That provider does not accept this kind of credential.', path: ['credential'] }
    );
export type ModelConnectionAddInput = z.infer<typeof modelConnectionAddInputSchema>;

/** A new pasted setup-token or API key for an existing connection of that kind; the id, label, order, web search and Agent pins stay. */
export const modelConnectionReplaceCredentialInputSchema = z
    .object({
        connectionId: idSchema,
        credential: modelConnectionCredentialSchema,
        serverId: idSchema,
    })
    .strict()
    .refine((input) => isPastedCredential(input.credential), {
        message: 'Signed-in connections reconnect by signing in again.',
        path: ['credential'],
    });
export type ModelConnectionReplaceCredentialInput = z.infer<
    typeof modelConnectionReplaceCredentialInputSchema
>;

export const modelConnectionTargetInputSchema = z
    .object({ connectionId: idSchema, serverId: idSchema })
    .strict();
export type ModelConnectionTargetInput = z.infer<typeof modelConnectionTargetInputSchema>;

export const modelConnectionRenameInputSchema = z
    .object({ connectionId: idSchema, label: modelConnectionLabelSchema, serverId: idSchema })
    .strict();
export type ModelConnectionRenameInput = z.infer<typeof modelConnectionRenameInputSchema>;

export const modelConnectionSetWebSearchInputSchema = z
    .object({ connectionId: idSchema, enabled: z.boolean(), serverId: idSchema })
    .strict();
export type ModelConnectionSetWebSearchInput = z.infer<
    typeof modelConnectionSetWebSearchInputSchema
>;

export const modelConnectionSetEnabledInputSchema = z
    .object({ connectionId: idSchema, enabled: z.boolean(), serverId: idSchema })
    .strict();
export type ModelConnectionSetEnabledInput = z.infer<typeof modelConnectionSetEnabledInputSchema>;

/** With `replaceConnectionId`, the signed-in credential replaces that connection's in place instead of adding one. */
export const modelSignInStartInputSchema = z
    .object({
        label: modelConnectionLabelSchema,
        provider: modelPlanProviderSchema,
        replaceConnectionId: idSchema.optional(),
        serverId: idSchema,
    })
    .strict();
export type ModelSignInStartInput = z.infer<typeof modelSignInStartInputSchema>;

export const modelSignInTargetInputSchema = z
    .object({ serverId: idSchema, signInId: idSchema })
    .strict();
export type ModelSignInTargetInput = z.infer<typeof modelSignInTargetInputSchema>;

/** The code from Google's page, or that page's address, for a sign-in in its `link` state. */
export const modelSignInCodeInputSchema = z
    .object({ code: z.string().trim().min(1).max(16_384), serverId: idSchema, signInId: idSchema })
    .strict();
export type ModelSignInCodeInput = z.infer<typeof modelSignInCodeInputSchema>;

const modelSignInBase = {
    expiresAt: timestampSchema,
    label: modelConnectionLabelSchema,
    provider: modelPlanProviderSchema,
    signInId: idSchema,
};

/**
 * A sign-in the runner is running for the App. A device code goes `waiting-for-code → code`, and
 * Google goes `waiting-for-link → link → checking`. Both then go `storing → connected | failed`, or
 * `cancelled` before `storing`.
 */
export const modelSignInSchema = z.discriminatedUnion('state', [
    z.object({ ...modelSignInBase, state: z.literal('waiting-for-code') }).strict(),
    z
        .object({
            ...modelSignInBase,
            state: z.literal('code'),
            userCode: z.string().min(1),
            verificationUri: z.url(),
        })
        .strict(),
    z.object({ ...modelSignInBase, state: z.literal('waiting-for-link') }).strict(),
    z
        .object({ ...modelSignInBase, link: googleSignInLinkSchema, state: z.literal('link') })
        .strict(),
    z.object({ ...modelSignInBase, state: z.literal('checking') }).strict(),
    z.object({ ...modelSignInBase, state: z.literal('storing') }).strict(),
    z
        .object({ ...modelSignInBase, connectionId: idSchema, state: z.literal('connected') })
        .strict(),
    z
        .object({ ...modelSignInBase, detail: z.string().min(1), state: z.literal('failed') })
        .strict(),
    z.object({ ...modelSignInBase, state: z.literal('cancelled') }).strict(),
]);
export type ModelSignIn = z.infer<typeof modelSignInSchema>;

/** A `storing` sign-in cannot be cancelled (`completing`); the App waits for it to land. A `connected` or `failed` one is `finished`. */
export const modelSignInCancelResultSchema = z.discriminatedUnion('cancelled', [
    z.object({ cancelled: z.literal(true), signIn: modelSignInSchema }).strict(),
    z.object({ cancelled: z.literal(false), reason: z.enum(['completing', 'finished']) }).strict(),
]);
export type ModelSignInCancelResult = z.infer<typeof modelSignInCancelResultSchema>;

export const modelConnectionAssignAgentInputSchema = z
    .object({ agentId: idSchema, connectionId: idSchema.nullable(), serverId: idSchema })
    .strict();
export type ModelConnectionAssignAgentInput = z.infer<typeof modelConnectionAssignAgentInputSchema>;

export const modelConnectionAgentAssignmentSchema = z
    .object({ agentId: idSchema, modelConnectionId: idSchema.nullable() })
    .strict();

/** A connection or a sign-in changed on this Server; the App refetches `modelConnections.list` and `modelConnections.signIn`. */
export const modelConnectionsUpdatedEventSchema = z.object({ serverId: idSchema }).strict();
export type ModelConnectionsUpdatedEvent = z.infer<typeof modelConnectionsUpdatedEventSchema>;

import * as z from 'zod';
import { idSchema } from './chat.ts';
import { mcpIconDataUrlSchema } from './mcp.ts';
import {
    agentRuntimeBrowserSettingsSchema,
    agentRuntimeSaveBrowserSettingsSchema,
} from './runtime/contracts.ts';
import { traceCarrierSchema } from './trace-context.ts';

export const browserSiteDomainSchema = z
    .string()
    .trim()
    .toLowerCase()
    .max(253)
    .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/u);

export const browserPolicySchema = z.strictObject({
    type: z.literal('browser-policy'),
    blockedDomains: z.array(z.string().max(253)).max(100),
});

/**
 * Authenticated Browser request for one Computer attachment. Connection settings
 * go through Server; the App never accesses the Computer socket.
 */
export const browserRequestSchema = z
    .object({
        operation: z.discriminatedUnion('kind', [
            z.object({ kind: z.literal('get') }).strict(),
            z.strictObject({ kind: z.literal('favicon'), domain: browserSiteDomainSchema }),
            z
                .object({
                    input: agentRuntimeSaveBrowserSettingsSchema,
                    kind: z.literal('save'),
                })
                .strict(),
        ]),
        requestId: idSchema,
        traceContext: traceCarrierSchema.optional(),
        type: z.literal('browser-request'),
    })
    .strict();

export type BrowserRequest = z.infer<typeof browserRequestSchema>;

export const browserResultSchema = z
    .object({
        error: z.string().trim().min(1).max(500).optional(),
        requestId: idSchema,
        result: z
            .discriminatedUnion('kind', [
                z.strictObject({
                    kind: z.literal('settings'),
                    value: agentRuntimeBrowserSettingsSchema,
                }),
                z.strictObject({
                    kind: z.literal('favicon'),
                    value: mcpIconDataUrlSchema.nullable(),
                }),
            ])
            .optional(),
        type: z.literal('browser-result'),
    })
    .strict()
    .refine((value) => Boolean(value.error) !== Boolean(value.result));

export type BrowserResult = z.infer<typeof browserResultSchema>;

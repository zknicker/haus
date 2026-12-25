import * as z from 'zod';

const itemSchema = z.looseObject({
    action: z.looseObject({ url: z.string().nullish() }).nullish(),
    clientId: z.string().nullish(),
    id: z.string(),
    query: z.string().optional(),
    text: z.string().optional(),
    type: z.string(),
});

const breakdownSchema = z.object({
    cachedInputTokens: z.number(),
    cacheWriteInputTokens: z.number().default(0),
    inputTokens: z.number(),
    outputTokens: z.number(),
    totalTokens: z.number(),
});

const errorSchema = z.looseObject({
    additionalDetails: z.string().nullish(),
    codexErrorInfo: z.unknown().optional(),
    message: z.string(),
});

export const codexItemParams = z.object({ item: itemSchema });
export const codexDeltaParams = z.object({ delta: z.string() });
const usageSchema = z.object({
    last: breakdownSchema,
    total: z.object({ totalTokens: z.number() }),
});
export const codexUsageParams = z.object({ tokenUsage: usageSchema, turnId: z.string() });
export const codexThreadUsage = z.object({ threadId: z.string(), tokenUsage: usageSchema });
export const codexErrorParams = z.object({ error: errorSchema, willRetry: z.boolean() });
const rateLimitWindow = z.object({ usedPercent: z.number() }).nullish();

export const codexRateLimitsParams = z.object({
    rateLimits: z.object({ primary: rateLimitWindow, secondary: rateLimitWindow }),
});
export const codexTurnCompletedParams = z.object({
    turn: z.object({ error: errorSchema.nullable(), id: z.string(), status: z.string() }),
});
export const codexMcpCall = z
    .object({
        _meta: z.object({ callId: z.string(), threadId: z.string() }),
        arguments: z.unknown().optional(),
        name: z.string(),
    })
    .transform(({ _meta, arguments: args, name }) => ({ ..._meta, args, name }));
export const codexThreadResult = z.object({ thread: z.object({ id: z.string() }) });
export const codexTurnResult = z.object({ turn: z.object({ id: z.string() }) });

export type CodexItem = z.infer<typeof itemSchema>;
export type CodexError = z.infer<typeof errorSchema>;
export type CodexTokens = z.infer<typeof breakdownSchema>;
export type CodexUsage = z.infer<typeof usageSchema>;

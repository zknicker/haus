import * as z from 'zod';
import { idSchema } from './chat-contract-primitives.ts';

export const devServerPortSchema = z.number().int().min(1).max(65_535);

export const devServerSchema = z.object({ agentId: idSchema, port: devServerPortSchema }).strict();
export type DevServer = z.infer<typeof devServerSchema>;

export const devServersReportSchema = z
    .object({ servers: z.array(devServerSchema).max(500), type: z.literal('dev-servers') })
    .strict();
export type DevServersReport = z.infer<typeof devServersReportSchema>;

export const devServerStopRequestSchema = z
    .object({
        operation: devServerSchema,
        requestId: idSchema,
        type: z.literal('dev-server-stop'),
    })
    .strict();

export const devServerStopAnswerSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('stopped') }).strict(),
    z.object({ error: z.string().trim().min(1).max(500), kind: z.literal('failed') }).strict(),
]);
export type DevServerStopRequest = z.infer<typeof devServerStopRequestSchema>;
export type DevServerStopAnswer = z.infer<typeof devServerStopAnswerSchema>;

export const devServerStopResultSchema = z
    .object({
        answer: devServerStopAnswerSchema,
        requestId: idSchema,
        type: z.literal('dev-server-stop-result'),
    })
    .strict();
export type DevServerStopResult = z.infer<typeof devServerStopResultSchema>;

export const devServersInputSchema = z.object({ serverId: idSchema, taskId: idSchema }).strict();

export const devServerStopInputSchema = devServersInputSchema
    .extend({ port: devServerPortSchema })
    .strict();

export const devServersViewSchema = z
    .object({
        canOpen: z.boolean(),
        computerId: idSchema.nullable(),
        ports: z.array(devServerPortSchema),
    })
    .strict();
export type DevServersView = z.infer<typeof devServersViewSchema>;

export const devServersChangedEventSchema = devServersInputSchema;
export type DevServersChangedEvent = z.infer<typeof devServersChangedEventSchema>;

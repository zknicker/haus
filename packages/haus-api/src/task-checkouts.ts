import * as z from 'zod';
import { idSchema } from './chat-contract-primitives.ts';
import { repoNameSchema } from './repos.ts';

export const taskCheckoutSchema = z
    .object({ branch: z.string().min(1).max(1024).nullable(), repo: repoNameSchema })
    .strict();
export type TaskCheckout = z.infer<typeof taskCheckoutSchema>;

export const reportedCheckoutSchema = taskCheckoutSchema.extend({ agentId: idSchema }).strict();
export type ReportedCheckout = z.infer<typeof reportedCheckoutSchema>;

export const taskCheckoutsReportSchema = z
    .object({
        checkouts: z.array(reportedCheckoutSchema).max(5000),
        type: z.literal('task-checkouts'),
    })
    .strict();
export type TaskCheckoutsReport = z.infer<typeof taskCheckoutsReportSchema>;

export const taskCheckoutsInputSchema = z.object({ serverId: idSchema, taskId: idSchema }).strict();

export const taskCheckoutsViewSchema = z
    .object({ checkouts: z.array(taskCheckoutSchema) })
    .strict();
export type TaskCheckoutsView = z.infer<typeof taskCheckoutsViewSchema>;

export const taskCheckoutsChangedEventSchema = taskCheckoutsInputSchema;
export type TaskCheckoutsChangedEvent = z.infer<typeof taskCheckoutsChangedEventSchema>;

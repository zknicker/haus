import * as z from 'zod';
import { idSchema } from './chat.ts';

/** Owner/Admin write of one Captain's idle pickup setting (`agent.setProactiveWork`). */
export const setAgentProactiveWorkInputSchema = z
    .object({
        agentId: idSchema,
        proactiveWork: z.boolean(),
        serverId: idSchema,
    })
    .strict();

export type SetAgentProactiveWorkInput = z.infer<typeof setAgentProactiveWorkInputSchema>;

export const agentProactiveWorkSchema = z
    .object({ agentId: idSchema, proactiveWork: z.boolean() })
    .strict();

export type AgentProactiveWork = z.infer<typeof agentProactiveWorkSchema>;

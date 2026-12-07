import * as z from 'zod';
import { idSchema } from './chat.ts';

/**
 * Which Captains one person keeps pinned in their sidebar's avatar grid. Every Captain is pinned
 * for everyone until that person unpins it, so the Server stores only the unpins.
 */
export const agentPinsInputSchema = z.object({ serverId: idSchema }).strict();

export const agentPinsSchema = z.object({ unpinnedAgentIds: z.array(idSchema) }).strict();

export type AgentPins = z.infer<typeof agentPinsSchema>;

/** The viewer's own pin on one Captain (`agent.setPinned`). */
export const setAgentPinnedInputSchema = z
    .object({
        agentId: idSchema,
        pinned: z.boolean(),
        serverId: idSchema,
    })
    .strict();

export type SetAgentPinnedInput = z.infer<typeof setAgentPinnedInputSchema>;

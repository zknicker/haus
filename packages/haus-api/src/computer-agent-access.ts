import * as z from 'zod';
import { idSchema } from './chat-contract-primitives.ts';

/**
 * A Device's **Access** (ADR 0057 decision 4, amended 2026-11-29): which agents
 * may run tools there. `private`, the default, allows only agents whose Machine
 * it is: Captains homed there and Tasks whose Machine it is. `shared` allows
 * every Captain on the Server too, through the per-call `computer` target. A
 * Task runs only on its own Machine either way.
 */
export const computerAgentAccessScopeSchema = z.enum(['private', 'shared']);
export type ComputerAgentAccessScope = z.infer<typeof computerAgentAccessScopeSchema>;

/**
 * `computer.setAgentAccessScope`: only the attacher makes a Device `shared`;
 * the attacher, an Owner, or an Admin makes it `private`, which fences the
 * Captains it bars. Publishes `computer.updated`.
 */
export const computerSetAgentAccessScopeInputSchema = z
    .object({ computerId: idSchema, scope: computerAgentAccessScopeSchema, serverId: idSchema })
    .strict();
export type ComputerSetAgentAccessScopeInput = z.infer<
    typeof computerSetAgentAccessScopeInputSchema
>;

/**
 * Access as `computer.list` shows it. `canShareAgentAccess` (set `shared`) is
 * the attacher only; `canChangeAgentAccess` (set `private`) is the attacher,
 * an Owner, or an Admin.
 */
export const computerAgentAccessSettingsSchema = z
    .object({
        agentAccessScope: computerAgentAccessScopeSchema,
        canChangeAgentAccess: z.boolean(),
        canShareAgentAccess: z.boolean(),
    })
    .strict();
export type ComputerAgentAccessSettings = z.infer<typeof computerAgentAccessSettingsSchema>;

/**
 * One row of `haus computer list` (`GET /api/agent/computers`): every Computer
 * on the Agent's Server. `machine` is the Agent's Machine, `allowed` is whether
 * the Computer's Access allows this Agent there, and `computerUse` is whether a
 * `desktop` call from this Agent would pass the switch.
 */
export const agentComputerEntrySchema = z
    .object({
        allowed: z.boolean(),
        computerId: idSchema,
        computerUse: z.boolean(),
        machine: z.boolean(),
        name: z.string().trim().min(1).max(100).nullable(),
        online: z.boolean(),
        operatingSystem: z.string().trim().min(1).max(100).nullable(),
    })
    .strict();
export type AgentComputerEntry = z.infer<typeof agentComputerEntrySchema>;

export const agentComputerListResponseSchema = z
    .object({ computers: z.array(agentComputerEntrySchema).max(200) })
    .strict();
export type AgentComputerListResponse = z.infer<typeof agentComputerListResponseSchema>;

import * as z from 'zod';
import { agentMessageSchema } from './agent-api-schemas.ts';

export const agentChannelSchema = z.object({
    archived: z.boolean(),
    member: z.boolean(),
    members: z.array(z.string().min(1)),
    name: z.string().min(1),
});

const directoryPersonSchema = z.object({
    description: z.string().nullable(),
    handle: z.string().min(1),
    id: z.string().min(1),
    timezone: z.string().nullable().optional(),
});

const agentProjectSchema = z.object({
    archived: z.boolean(),
    captains: z.array(z.string().min(1)),
    description: z.string().nullable(),
    home: z.boolean(),
    key: z.string().min(1),
    name: z.string().min(1),
});

const sectionTotalSchema = z.number().int().nonnegative();

export const agentServerInfoSchema = z.object({
    agents: z.array(directoryPersonSchema),
    channels: z.array(agentChannelSchema),
    hasMore: z.object({
        agents: z.boolean(),
        channels: z.boolean(),
        humans: z.boolean(),
        projects: z.boolean(),
    }),
    humans: z.array(directoryPersonSchema),
    limit: z.number().int().positive(),
    offset: z.number().int().nonnegative(),
    projects: z.array(agentProjectSchema),
    total: z.object({
        agents: sectionTotalSchema,
        channels: sectionTotalSchema,
        humans: sectionTotalSchema,
        projects: sectionTotalSchema,
    }),
});

export const agentChannelListSchema = z.object({ channels: z.array(agentChannelSchema) });

export const agentChannelCreateSchema = z.discriminatedUnion('state', [
    z.object({
        channel: agentChannelSchema,
        message: agentMessageSchema,
        state: z.literal('sent'),
    }),
    z.object({ channel: agentChannelSchema, state: z.literal('exists') }),
]);

export const agentChannelWriteSchema = z.object({ channel: agentChannelSchema });

export const agentChannelMembersSchema = z.object({
    members: z.array(
        z.object({
            description: z.string().nullable(),
            handle: z.string().min(1),
            role: z.enum(['human', 'agent']),
            timezone: z.string().nullable().optional(),
        })
    ),
    target: z.string().min(1),
});

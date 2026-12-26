import * as z from 'zod';
import { channelColorSchema, channelIconSchema } from './channel-appearance.ts';
import { channelDescriptionInputSchema, channelDescriptionSchema } from './channel-description.ts';
import { idSchema, timestampSchema } from './chat-contract-primitives.ts';
import { taskKeyPrefixSchema } from './task-key-ledger.ts';

export const projectNameSchema = z
    .string()
    .trim()
    .min(1)
    .max(32)
    .regex(/^[A-Za-z0-9_-]+$/u);

export const projectSchema = z
    .object({
        archivedAt: timestampSchema.nullable(),
        color: channelColorSchema.nullable(),
        /** The Machine a Task started here runs on when its starter names none; null asks for one. */
        defaultMachine: z
            .object({
                computerId: idSchema,
                computerName: z.string().trim().min(1).max(100).nullable(),
            })
            .strict()
            .nullable(),
        description: channelDescriptionSchema.nullable(),
        /** The non-retired Agents whose home this Project is. */
        homeAgentIds: z.array(idSchema),
        icon: channelIconSchema.nullable(),
        id: idSchema,
        key: taskKeyPrefixSchema,
        keyEditable: z.boolean(),
        name: projectNameSchema,
        serverId: idSchema,
        taskKeyId: idSchema,
    })
    .strict();

export type Project = z.infer<typeof projectSchema>;

const projectEditFields = {
    color: channelColorSchema.nullable().optional(),
    description: channelDescriptionInputSchema,
    icon: channelIconSchema.nullable().optional(),
    key: taskKeyPrefixSchema.optional(),
};

export const projectCreateInputSchema = z
    .object({ ...projectEditFields, name: projectNameSchema, serverId: idSchema })
    .strict();

export type ProjectCreateInput = z.infer<typeof projectCreateInputSchema>;

export const projectUpdateInputSchema = z
    .object({
        ...projectEditFields,
        name: projectNameSchema.optional(),
        projectId: idSchema,
        serverId: idSchema,
    })
    .strict();

export type ProjectUpdateInput = z.infer<typeof projectUpdateInputSchema>;

export const projectMutationResultSchema = z.object({ project: projectSchema }).strict();

export type ProjectMutationResult = z.infer<typeof projectMutationResultSchema>;

export const projectLifecycleInputSchema = z
    .object({ projectId: idSchema, serverId: idSchema })
    .strict();

export const projectDeleteInputSchema = projectLifecycleInputSchema
    .extend({ confirmation: z.string().trim().min(1).max(32) })
    .strict();

/** `agent.setHome`: a person moves an Agent's home. An Agent never moves itself. */
export const agentSetHomeInputSchema = z
    .object({ agentId: idSchema, projectId: idSchema, serverId: idSchema })
    .strict();

export type AgentSetHomeInput = z.infer<typeof agentSetHomeInputSchema>;

export const agentHomeSchema = z
    .object({ agentId: idSchema, homeProjectId: idSchema, previousProjectId: idSchema })
    .strict();

export type AgentHome = z.infer<typeof agentHomeSchema>;

/** `project.setDefaultMachine`: a person picks the Project's default Machine, or none. */
export const projectSetDefaultMachineInputSchema = z
    .object({ computerId: idSchema.nullable(), projectId: idSchema, serverId: idSchema })
    .strict();

export type ProjectSetDefaultMachineInput = z.infer<typeof projectSetDefaultMachineInputSchema>;

export const projectListInputSchema = z.object({ serverId: idSchema }).strict();

export const projectListSchema = z.array(projectSchema);

/**
 * - `PROJECT_HAS_AGENTS`: archiving or deleting a Project that is still some
 *   Agent's home; move them first.
 */
export const projectErrorCodeSchema = z.enum([
    'PROJECT_HAS_AGENTS',
    'PROJECT_KEY_FIXED',
    'PROJECT_NAME_TAKEN',
    'TASK_KEY_TAKEN',
]);

export type ProjectErrorCode = z.infer<typeof projectErrorCodeSchema>;

export const projectUpdatedEventSchema = z
    .object({ projectId: idSchema, serverId: idSchema })
    .strict();

export type ProjectUpdatedEvent = z.infer<typeof projectUpdatedEventSchema>;

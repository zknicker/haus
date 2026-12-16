import * as z from 'zod';
import { idSchema } from './chat.ts';

const agentColorsByLabel = {
    Slate: '#64748b',
    Orange: '#ea580c',
    Gold: '#b8860b',
    Red: '#ef4444',
    Pink: '#ec4899',
    Purple: '#a855f7',
    Indigo: '#6366f1',
    Blue: '#2563eb',
    Sky: '#0284c7',
    Teal: '#0d9488',
    Green: '#16a34a',
} as const;

/** Automatic avatar colours stay on the stable palette. */
export const avatarColorSchema = z.enum(agentColorsByLabel);
export type AvatarColor = z.infer<typeof avatarColorSchema>;

/** The same opaque sRGB colour drives the avatar, name and chat tint. */
export const agentColorSchema = z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/u)
    .toLowerCase();

export type AgentColor = z.infer<typeof agentColorSchema>;

export const agentColorPresets = Object.entries(agentColorsByLabel).map(([label, color]) => ({
    color,
    label,
}));

/** Owner/Admin write of one Agent's colour (`agent.setColor`); null returns it to derived. */
export const setAgentColorInputSchema = z
    .object({
        agentId: idSchema,
        color: agentColorSchema.nullable(),
        serverId: idSchema,
    })
    .strict();

export type SetAgentColorInput = z.infer<typeof setAgentColorInputSchema>;

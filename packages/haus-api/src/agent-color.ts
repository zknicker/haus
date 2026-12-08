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

/**
 * The colours an Agent may wear: its name above chat bubbles and the tint of a person's bubbles in
 * its chat. Mid-tone values, so each clears 3:1 against both the light and the dark page. On the
 * `Agent` shape, `color` is the chosen preset and `avatarColor` the preset nearest the avatar's
 * dominant colour (null without an avatar or for a near-grey one). The App shows `color`, then
 * `avatarColor`, then a stable preset hashed from the id.
 */
export const agentColorSchema = z.enum(agentColorsByLabel);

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

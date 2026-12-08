import { z } from 'zod';

export type ServerRole = 'admin' | 'member' | 'owner';

export const serverSlugSchema = z
    .string()
    .min(2)
    .max(32)
    .regex(
        /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/u,
        'A Server address uses lowercase letters, numbers, and hyphens.'
    );

export const serverDisplayNameSchema = z.string().trim().min(1).max(64);

export const serverIdSchema = z.string().min(1);

export interface ServerSummary {
    displayName: string;
    id: string;
    role: ServerRole;
    slug: string;
}

export interface ServerChannel {
    id: string;
    name: string;
}

export interface ServerDetail extends ServerSummary {
    channels: ServerChannel[];
    viewerUserId: string;
}

export const allChannelName = 'all';
export const allChannelDescription = 'General channel for all members and team-wide announcements.';

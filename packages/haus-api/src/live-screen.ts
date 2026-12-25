import * as z from 'zod';
import { idSchema } from './chat-contract-primitives.ts';
import { devServerPortSchema } from './dev-servers.ts';

export const liveSurfaceSchema = z.enum(['browser', 'desktop']);
export type LiveSurface = z.infer<typeof liveSurfaceSchema>;
export const liveSizeSchema = z.object({
    height: z.int().min(200).max(4096),
    scale: z.number().min(1).max(2),
    width: z.int().min(200).max(4096),
});
export type LiveSize = z.infer<typeof liveSizeSchema>;
export const liveViewSchema = z.discriminatedUnion('surface', [
    z.object({ agentId: idSchema, surface: liveSurfaceSchema }),
    z.object({
        agentId: idSchema,
        port: devServerPortSchema,
        size: liveSizeSchema.optional(),
        surface: z.literal('dev-server'),
    }),
]);
export type LiveView = z.infer<typeof liveViewSchema>;
const point = z.number().min(0).max(1);
const pixel = z.number().int().min(1).max(32768);
export const liveInputSchema = z.discriminatedUnion('kind', [
    z.object({
        kind: z.literal('pointer'),
        phase: z.enum(['down', 'up', 'move']),
        x: point,
        y: point,
        button: z.int().min(0).max(2),
        buttons: z.int().min(0).max(7),
    }),
    z.object({
        kind: z.literal('wheel'),
        x: point,
        y: point,
        dx: z.int().min(-4096).max(4096),
        dy: z.int().min(-4096).max(4096),
    }),
    z.object({
        kind: z.literal('key'),
        down: z.boolean(),
        key: z.string().max(64),
        code: z.string().max(64),
        modifiers: z.int().min(0).max(15),
        keyCode: z.int().min(0).max(65535),
    }),
    z.object({ kind: z.literal('text'), text: z.string().min(1).max(2048) }),
    z.object({ kind: z.literal('release') }),
]);
export type LiveInput = z.infer<typeof liveInputSchema>;

export const liveActionSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('take') }),
    z.object({ kind: z.literal('return') }),
    z.object({ kind: z.literal('switch') }),
    z.object({ kind: z.literal('keepalive') }),
    z.object({ kind: z.literal('input'), event: liveInputSchema }),
    liveSizeSchema.extend({ kind: z.literal('resize') }),
]);
export type LiveAction = z.infer<typeof liveActionSchema>;
export const liveCommandSchema = z.object({
    type: z.literal('live-command'),
    id: idSchema,
    action: z.union([
        liveActionSchema,
        z.object({ kind: z.literal('open'), view: liveViewSchema }),
        z.object({ kind: z.literal('close') }),
    ]),
});
export type LiveCommand = z.infer<typeof liveCommandSchema>;

export const liveActivitySchema = z.object({
    type: z.literal('live-activity'),
    agentId: idSchema,
    surface: liveSurfaceSchema,
    phase: z.enum(['work', 'request', 'idle', 'end']),
    invocationId: idSchema,
});
export type LiveActivity = z.infer<typeof liveActivitySchema>;
export const liveEventSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('control'), active: z.boolean() }),
    z.object({ kind: z.literal('error'), message: z.string().max(300) }),
    z.object({
        kind: z.literal('frame'),
        data: z.string().min(1).max(4_000_000),
        width: pixel,
        height: pixel,
        format: z.enum(['jpeg', 'key', 'delta']),
        origin: z.string().max(512).optional(),
    }),
]);
export type LiveEvent = z.infer<typeof liveEventSchema>;
export const liveResultSchema = z.object({
    type: z.literal('live-result'),
    id: idSchema,
    event: liveEventSchema,
});
export type LiveResult = z.infer<typeof liveResultSchema>;

import * as z from 'zod';

export const realtimeMarkHeader = 'x-haus-realtime-mark';

const realtimeMarkSchema = z
    .object({ process: z.string().min(1), sequence: z.number().int().nonnegative() })
    .strict();

export type RealtimeMark = z.infer<typeof realtimeMarkSchema>;

export const realtimeChangesSchema = z
    .object({
        process: z.string().min(1),
        streams: z.record(z.string(), z.number().int().nonnegative()),
    })
    .strict();

export type RealtimeChanges = z.infer<typeof realtimeChangesSchema>;

export function formatRealtimeMark({ process, sequence }: RealtimeMark) {
    return `${process}:${sequence}`;
}

export function parseRealtimeMark(value: string | null | undefined) {
    const [process = '', sequence = ''] = value?.split(':') ?? [];
    return (
        realtimeMarkSchema.safeParse({
            process,
            sequence: sequence === '' ? Number.NaN : Number(sequence),
        }).data ?? null
    );
}

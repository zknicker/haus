import * as z from 'zod';

/** The last door; Dec 25 and later show every door open. */
export const adventDoorCount = 24;

/**
 * One fact per door, in door order (Dec 1 is `messages-sent`). The App maps
 * each fact to its painted ornament; the Server picks the counts and copy.
 */
export const adventFacts = [
    'messages-sent',
    'loudest-channel',
    'busiest-hour',
    'full-house',
    'early-bird',
    'agents-at-table',
    'most-thanked-agent',
    'files-shared',
    'night-owl',
    'closest-dm',
    'longest-conversation',
    'tokens-used',
    'quickest-reply',
    'busiest-day',
    'tasks-closed',
    'new-channels',
    'quiet-month',
    'conversations-started',
    'favorite-reaction',
    'hardest-worker',
    'in-demand',
    'longest-streak',
    'weekends-off',
    'recap',
] as const;
export const adventFactSchema = z.enum(adventFacts);
export type AdventFact = z.infer<typeof adventFactSchema>;

/** One run of the innkeeper's line; `strong` runs carry the numbers and names. */
export const adventLineRunSchema = z
    .object({ strong: z.boolean(), text: z.string().min(1) })
    .strict();
export type AdventLineRun = z.infer<typeof adventLineRunSchema>;
export const adventLineSchema = z.array(adventLineRunSchema).min(1);

const adventDoorSchema = z.number().int().min(1).max(adventDoorCount);

export const adventFactEntrySchema = z
    .object({
        day: adventDoorSchema,
        fact: adventFactSchema.exclude(['recap']),
        kind: z.literal('fact'),
        line: adventLineSchema,
        title: z.string().min(1),
    })
    .strict();

export const adventRecapEntrySchema = z
    .object({
        closing: adventLineSchema,
        day: z.literal(adventDoorCount),
        fact: z.literal('recap'),
        kind: z.literal('recap'),
        stats: z
            .array(z.object({ label: z.string().min(1), value: z.string().min(1) }).strict())
            .min(1)
            .max(8),
        title: z.string().min(1),
    })
    .strict();

export const adventEntrySchema = z.discriminatedUnion('kind', [
    adventFactEntrySchema,
    adventRecapEntrySchema,
]);
export type AdventEntry = z.infer<typeof adventEntrySchema>;

/**
 * `advent.calendar`: the doors open so far. `throughDay` is the member's
 * local day of December (25 opens every door); `timeZone` is the App's IANA
 * zone, used for hours, days and the year's bounds. The Server refuses a
 * `throughDay` past the latest December day anywhere on Earth.
 */
export const adventCalendarInputSchema = z
    .object({
        serverId: z.string().trim().min(1),
        throughDay: z
            .number()
            .int()
            .min(1)
            .max(adventDoorCount + 1),
        timeZone: z.string().trim().min(1),
        year: z.number().int().min(2025).max(2100),
    })
    .strict();
export type AdventCalendarInput = z.infer<typeof adventCalendarInputSchema>;

export const adventCalendarSchema = z
    .object({
        /** Entries for days 1 through min(throughDay, 24), in day order. */
        entries: z.array(adventEntrySchema).max(adventDoorCount),
        year: z.number().int(),
    })
    .strict();
export type AdventCalendar = z.infer<typeof adventCalendarSchema>;

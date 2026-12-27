import { and, asc, eq, isNull } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable } from '../postgres/schema.ts';

export type HearingPlace = 'channel' | 'reply' | 'task';

export interface Hearer {
    follows: boolean;
    mentioned: boolean;
}

const hearingRules: Record<HearingPlace, (hearer: Hearer) => boolean> = {
    channel: () => true,
    reply: () => true,
    task: ({ follows, mentioned }) => mentioned || follows,
};

const hearingCandidatesAreCaptains = eq(agentsTable.kind, 'captain');

export function hears(place: HearingPlace, hearer: Hearer) {
    return hearingRules[place](hearer);
}

export async function listHearingCandidates(db: Pick<HausDatabase, 'select'>, serverId: string) {
    return await db
        .select({
            handle: agentsTable.handle,
            homeProjectId: agentsTable.homeProjectId,
            id: agentsTable.id,
        })
        .from(agentsTable)
        .where(
            and(
                eq(agentsTable.serverId, serverId),
                isNull(agentsTable.retiredAt),
                hearingCandidatesAreCaptains
            )
        )
        .orderBy(asc(agentsTable.createdAt), asc(agentsTable.id));
}

export async function listHearers(
    db: Pick<HausDatabase, 'select'>,
    input: { projectId: string; serverId: string }
) {
    return (await listHearingCandidates(db, input.serverId)).filter(
        (agent) => agent.homeProjectId === input.projectId
    );
}

import type { UpdateAgentProfileInput } from '@haus/api';
import { and, eq, isNotNull, or } from 'drizzle-orm';
import { readPendingChange } from '../agent-machine/machine-change-store.ts';
import { insideFolder } from '../artifacts/path.ts';
import { agentsByHandle } from '../drive/areas.ts';
import { moveAreaFolder } from '../drive/project-folder.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { violatesConstraint } from '../postgres/constraint-violation.ts';
import {
    agentDeliveryTable as delivery,
    agentsTable as agents,
    artifactRevisionsTable as revisions,
    artifactsTable as files,
    tasksTable as tasks,
} from '../postgres/schema.ts';
import { hasOutstandingScripts } from '../reminders/reminder-script-placement.ts';
import { participantHandleConstraint } from '../servers/participant-handles.ts';

export class HandleConflictError extends Error {}

export async function renameCaptain(
    tx: HausDatabase,
    input: { serverId: string; agentId: string; computerId: string; handle: string },
    change: NonNullable<UpdateAgentProfileInput['handleChange']>
) {
    const { serverId, agentId, handle } = input;
    if (handle !== change.from) {
        throw new HandleConflictError('The handle changed. Reopen the profile and try again.');
    }
    if ((await agentsByHandle(tx, serverId, handle)).length > 1) {
        throw new HandleConflictError(
            'A retired Captain shares this handle. Its archived Drive folder needs review first.'
        );
    }
    if (await isBusy(tx, input)) {
        throw new HandleConflictError(
            'Wait for this Captain and its Tasks to finish working before changing the handle.'
        );
    }
    const from = `agents/${handle}`;
    const to = `agents/${change.to}`;
    const [occupied] = await tx
        .select({ id: files.id })
        .from(files)
        .where(and(eq(files.serverId, serverId), insideFolder(to)))
        .limit(1);
    if (occupied || (await agentsByHandle(tx, serverId, change.to)).length) {
        throw new HandleConflictError(`@${change.to} is already in use.`);
    }
    const [upload] = await tx
        .select({ id: files.id })
        .from(files)
        .innerJoin(revisions, eq(revisions.artifactId, files.id))
        .where(
            and(eq(files.serverId, serverId), insideFolder(from), eq(revisions.state, 'uploading'))
        )
        .limit(1);
    if (upload) {
        throw new HandleConflictError(
            'Wait for Drive uploads to finish before changing the handle.'
        );
    }
    try {
        await tx
            .update(agents)
            .set({ handle: change.to })
            .where(and(eq(agents.serverId, serverId), eq(agents.id, agentId)));
    } catch (error) {
        if (
            violatesConstraint(error, participantHandleConstraint) ||
            violatesConstraint(error, 'agents_server_handle_key')
        ) {
            throw new HandleConflictError(`@${change.to} is already in use.`);
        }
        throw error;
    }
    await moveAreaFolder(tx, { area: `agent:${agentId}`, from, serverId, to });
}

async function isBusy(
    tx: HausDatabase,
    input: { serverId: string; agentId: string; computerId: string }
) {
    const [running] = await tx
        .select({ id: delivery.agentId })
        .from(delivery)
        .leftJoin(tasks, eq(tasks.agentId, delivery.agentId))
        .where(
            and(
                eq(delivery.serverId, input.serverId),
                isNotNull(delivery.activeRunId),
                or(eq(delivery.agentId, input.agentId), eq(tasks.captainId, input.agentId))
            )
        )
        .limit(1);
    return (
        running || (await readPendingChange(tx, input)) || (await hasOutstandingScripts(tx, input))
    );
}

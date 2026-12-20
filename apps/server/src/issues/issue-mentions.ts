import {
    formatAgentReferenceTarget,
    ISSUE_COMMENT_MAX_CHARS,
    parseAgentReferenceTarget,
    readMarkdownAddresses,
} from '@haus/api';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentInboxTable, agentsTable, serverMembershipsTable } from '../postgres/schema.ts';
import { IssueInvariantError } from './issue-errors.ts';
import { decodeIssueEvent } from './issue-inbox.ts';

type Reader = Pick<HausDatabase, 'select'>;

export async function resolveIssueMentions(db: Reader, serverId: string, body: string) {
    const { handles, targets } = readMarkdownAddresses(body);
    const ids = new Set(targets.map(parseAgentReferenceTarget).filter(Boolean));
    if (!handles.length && !ids.size) {
        return { body, captains: [] };
    }
    const rows = await db
        .select({
            handle: agentsTable.handle,
            id: agentsTable.id,
            person: serverMembershipsTable.userId,
        })
        .from(agentsTable)
        .leftJoin(
            serverMembershipsTable,
            and(
                eq(serverMembershipsTable.serverId, serverId),
                isNull(serverMembershipsTable.revokedAt),
                sql`lower(${serverMembershipsTable.handle}) = ${agentsTable.handle}`
            )
        )
        .where(
            and(
                eq(agentsTable.serverId, serverId),
                eq(agentsTable.kind, 'captain'),
                isNull(agentsTable.retiredAt)
            )
        );
    const byHandle = new Map(rows.filter((row) => !row.person).map((row) => [row.handle, row.id]));
    const parts: string[] = [];
    let cursor = 0;
    for (const { handle, start, end } of handles) {
        const id = byHandle.get(handle);
        if (id) {
            ids.add(id);
            parts.push(
                body.slice(cursor, start),
                `[@${handle}](${formatAgentReferenceTarget(id)})`
            );
            cursor = end;
        }
    }
    parts.push(body.slice(cursor));
    const linked = parts.join('');
    if (linked.length > ISSUE_COMMENT_MAX_CHARS) {
        throw new IssueInvariantError(
            'The comment exceeds the character limit with its Captain links. Shorten it and try again.'
        );
    }
    return { body: linked, captains: rows.filter((row) => ids.has(row.id)) };
}

export async function wasMentionedInComment(
    db: Reader,
    input: { agentId: string; commentId: string; issueId: string; serverId: string }
) {
    const [row] = await db
        .select({ content: agentInboxTable.content })
        .from(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.serverId, input.serverId),
                eq(agentInboxTable.agentId, input.agentId),
                eq(agentInboxTable.source, 'issue_event'),
                eq(agentInboxTable.dedupeKey, `issue-event:${input.issueId}:${input.commentId}`)
            )
        );
    if (!row) {
        return false;
    }
    const { change } = decodeIssueEvent(row.content);
    return change.kind === 'commented' && change.mentioned === true;
}

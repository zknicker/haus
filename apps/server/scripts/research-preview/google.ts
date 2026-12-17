import { createHash } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { HausDatabase } from '../../src/postgres/connection.ts';
import { agentsTable as agents } from '../../src/postgres/schema.ts';
import { readGrantedConnections } from '../../src/server-mcp/agent-access.ts';
import { extractAttachment, readMail } from '../../src/server-mcp/gmail-attachment.ts';
import { googleReader, type GoogleRead } from '../../src/server-mcp/google-read.ts';
import type { AgentScope } from '../../src/server-mcp/project-grants.ts';
import type { RecordSource, Snapshot } from './preview.ts';

export async function snapshot(db: HausDatabase, scope: AgentScope, since: Date) {
    const profile = async () => {
        const [row] = await db
            .select({ handle: agents.handle, role: agents.description, zone: agents.homeTimezone })
            .from(agents)
            .where(
                and(
                    eq(agents.id, scope.agentId),
                    eq(agents.serverId, scope.serverId),
                    eq(agents.kind, 'captain'),
                    isNull(agents.retiredAt)
                )
            );
        if (!row?.role) {
            throw new Error('Select an active Captain with a description.');
        }
        return { ...row, role: row.role };
    };
    const captain = await profile();
    const connections = await readGrantedConnections(db, scope);
    const signal = AbortSignal.timeout(240000);
    const connect = (service: 'gmail' | 'google-calendar') => {
        const matches = connections.filter((c) => c.preset === service);
        if (matches.length !== 1) {
            throw new Error('The pilot requires one granted ' + service + ' account.');
        }
        return googleReader(db, scope, matches[0].id, service, signal);
    };
    const gmail = await connect('gmail');
    const calendar = await connect('google-calendar');
    if (gmail.operator !== calendar.operator) {
        throw new Error('Google connections belong to different operators.');
    }
    const binding = createHash('sha256')
        .update(JSON.stringify([scope, gmail.binding, calendar.binding]))
        .digest('hex');
    const records = await googleRecords(gmail.read, calendar.read, since);
    return {
        binding,
        captain,
        records,
        verify: async () => {
            await gmail.verify();
            await calendar.verify();
            if (JSON.stringify(await profile()) !== JSON.stringify(captain)) {
                throw new Error('Captain profile changed.');
            }
        },
    } satisfies Snapshot;
}

const event = z.object({
    id: z.string(),
    etag: z.string(),
    status: z.string(),
    updated: z.string(),
    summary: z.string().optional(),
    start: z.unknown().optional(),
    end: z.unknown().optional(),
});
const page = z.object({ nextPageToken: z.string().optional() });

export async function googleRecords(gmail: GoogleRead, calendar: GoogleRead, since: Date) {
    const records: RecordSource[] = [];
    let token: string | undefined;
    do {
        const result = page
            .extend({ messages: z.array(z.object({ id: z.string() })).default([]) })
            .parse(
                await gmail('messages', {
                    q: 'in:inbox -category:promotions after:' + Math.floor(since.getTime() / 1000),
                    maxResults: '100',
                    ...(token ? { pageToken: token } : {}),
                })
            );
        for (const { id } of result.messages) {
            records.push({ id: 'mail/' + id, revision: id, read: () => mailEvidence(gmail, id) });
        }
        token = result.nextPageToken;
    } while (token);
    do {
        const result = page.extend({ items: z.array(event).default([]) }).parse(
            await calendar('events', {
                timeMin: since.toISOString(),
                timeMax: new Date(since.getTime() + 15 * 86400000).toISOString(),
                showDeleted: 'true',
                singleEvents: 'true',
                ...(token ? { pageToken: token } : {}),
            })
        );
        for (const item of result.items) {
            records.push({
                id: 'calendar/' + item.id,
                revision: item.etag,
                context: Date.parse(item.updated) < since.getTime(),
                read: async () => ({ evidence: item }),
            });
        }
        token = result.nextPageToken;
    } while (token);
    return records;
}

async function mailEvidence(read: GoogleRead, id: string) {
    const { mail, parts, attachments } = await readMail(read, id);
    const header = (key: string) =>
        mail.payload.headers?.find((h) => h.name.toLowerCase() === key)?.value.slice(0, 256);
    const plain = parts.find((p) => !p.filename && p.mimeType === 'text/plain' && p.body.data)?.body
        .data;
    const content = plain ? Buffer.from(plain, 'base64url').toString('utf8') : undefined;
    return {
        evidence: {
            from: header('from'),
            subject: header('subject'),
            received: new Date(Number(mail.internalDate)).toISOString(),
            text: (content?.slice(0, 3500) ?? mail.snippet)?.replace(/https?:\/\/\S+/giu, '[link]'),
            partial: !content || content.length > 3500,
        },
        files: attachments.map((part) => ({
            id: 'mail/' + id + '/' + part.partId,
            name: part.filename.slice(0, 180),
            read: () => extractAttachment(read, id, part),
        })),
    };
}

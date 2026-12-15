import { artifactTextMaxBytes } from '@haus/api';
import { and, eq, isNull } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { parseDocument } from 'yaml';
import { insideFolder, live } from '../artifacts/path.ts';
import { type ArtifactStorage, requireArtifactStorage } from '../artifacts/storage.ts';
import { artifactTextFromBytes } from '../artifacts/text.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentsTable,
    artifactsTable as files,
    artifactRevisionsTable as revisions,
} from '../postgres/schema.ts';
import { authorizeAgentRunner, sendAgentApiError } from './auth.ts';

export function registerSkillRoutes(
    app: FastifyInstance,
    db: HausDatabase,
    storage: ArtifactStorage | null
) {
    for (const path of ['/api/agent/skills', '/api/agent/skills/:skillId']) {
        app.get<{ Params: { skillId?: string } }>(path, async (request, reply) => {
            const runner = await authorizeAgentRunner(db, request);
            if (!runner) {
                return sendAgentApiError(
                    reply,
                    401,
                    'MISSING_TOKEN',
                    'A valid runner credential is required.'
                );
            }
            const { skillId } = request.params;
            if (skillId !== undefined && !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/u.test(skillId)) {
                return sendAgentApiError(reply, 400, 'INVALID_ARG', 'Invalid skill name.');
            }
            const [owner] = await db
                .select({ handle: agentsTable.handle })
                .from(agentsTable)
                .where(
                    and(
                        eq(agentsTable.serverId, runner.serverId),
                        eq(agentsTable.id, runner.agentId),
                        isNull(agentsTable.retiredAt)
                    )
                );
            if (!owner) {
                return sendAgentApiError(reply, 404, 'NOT_FOUND', 'Agent not found.');
            }
            const root = 'agents/' + owner.handle + '/skills';
            const rows = await db
                .select({
                    path: files.path,
                    key: revisions.objectKey,
                    hash: revisions.sha256,
                    size: revisions.byteSize,
                })
                .from(files)
                .innerJoin(revisions, eq(files.currentRevisionId, revisions.id))
                .where(
                    and(
                        live(runner.serverId),
                        insideFolder(skillId ? root + '/' + skillId : root),
                        eq(revisions.state, 'ready')
                    )
                )
                .orderBy(files.path);
            const skills = [];
            for (const row of rows) {
                const [, , , id, file, ...extra] = row.path.split('/');
                if (!id || file?.toLowerCase() !== 'skill.md' || extra.length || !row.hash) {
                    continue;
                }
                if (row.size > artifactTextMaxBytes) {
                    return sendAgentApiError(
                        reply,
                        413,
                        'TOO_LARGE',
                        'Skill instructions exceed the text limit.'
                    );
                }
                const content = artifactTextFromBytes(
                    await requireArtifactStorage(storage).read(row.key, artifactTextMaxBytes + 1)
                );
                if (content.status !== 'text') {
                    return sendAgentApiError(
                        reply,
                        422,
                        'INVALID_CONTENT',
                        'Skill instructions must be UTF-8 text.'
                    );
                }
                const summary = { id, name: id, description: description(content.text) };
                if (skillId) {
                    const supportFiles = rows.flatMap((other) =>
                        other !== row && other.hash
                            ? [{ hash: other.hash, path: other.path.split('/').slice(4).join('/') }]
                            : []
                    );
                    return { ...summary, content: content.text, hash: row.hash, supportFiles };
                }
                skills.push(summary);
            }
            return skillId
                ? sendAgentApiError(reply, 404, 'NOT_FOUND', 'Skill not found.')
                : { skills };
        });
    }
}

function description(text: string) {
    const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u.exec(text);
    const doc = parseDocument(frontmatter?.[1] ?? '');
    const value = doc.get('description') ?? doc.get('summary');
    return (
        (typeof value === 'string' && value.trim()) ||
        text
            .slice(frontmatter?.[0].length ?? 0)
            .trim()
            .split('\n')[0]
            ?.replace(/^#+\s*/u, '') ||
        'Agent skill'
    ).slice(0, 500);
}

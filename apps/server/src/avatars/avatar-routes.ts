import type { FastifyInstance } from 'fastify';
import type { HausDatabase } from '../postgres/connection.ts';
import { avatarRoutePrefix } from './avatar-url.ts';
import { readAvatar } from './read-avatar.ts';

interface AvatarRouteDependencies {
    db: HausDatabase;
}

export function registerAvatarRoutes(app: FastifyInstance, dependencies: AvatarRouteDependencies) {
    app.get<{ Params: { avatarId: string } }>(
        `${avatarRoutePrefix}/:avatarId`,
        async (request, reply) => {
            const avatar = await readAvatar(dependencies.db, request.params.avatarId);

            if (!avatar) {
                return await reply.code(404).send({ error: 'No avatar exists with that id.' });
            }

            reply.headers({
                'cache-control': 'public, max-age=31536000, immutable',
                'content-length': avatar.byteSize,
                'content-type': avatar.mediaType,
                'x-content-type-options': 'nosniff',
            });
            return await reply.send(Buffer.from(avatar.bytes));
        }
    );
}

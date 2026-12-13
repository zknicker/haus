import type { FastifyInstance } from 'fastify';

export function registerGithubSinkRoute(app: FastifyInstance, path: string) {
    return app.register(async (scope) => {
        scope.removeAllContentTypeParsers();
        scope.addContentTypeParser('*', (_request, payload, done) => {
            payload.resume();
            done(null, undefined);
        });
        scope.post(path, (_request, reply) => reply.code(204).send());
    });
}

import type { Credential, CredentialStore } from '@earendil-works/pi-ai';
import { modelOAuthCredentialSchema, type RunnerModelConnection } from '@haus/api';
import type { ConnectionBook } from '../model-connections/connection-book.ts';
import type { RunnerLink } from '../run-context.ts';

export function connectionCredentialStore(input: {
    book: ConnectionBook;
    connectionId: string;
    link: RunnerLink;
    providerId: string;
}) {
    const read = (providerId: string) =>
        Promise.resolve(
            providerId === input.providerId
                ? piCredentialOf(
                      input.book.get(input.connectionId),
                      input.book.refusedAccess(input.connectionId)
                  )
                : undefined
        );
    const store: CredentialStore = {
        delete: () =>
            Promise.reject(new Error('Model connections are removed in Settings → Models.')),
        async list() {
            const credential = await read(input.providerId);
            return credential ? [{ providerId: input.providerId, type: credential.type }] : [];
        },
        modify: (providerId, change) =>
            input.book.serialize(input.connectionId, async () => {
                const current = await read(providerId);
                const next = await change(current);
                if (next === undefined) {
                    return current;
                }
                if (current?.type !== 'oauth' || next.type !== 'oauth') {
                    throw new Error('Only an OAuth refresh may change a model connection.');
                }
                const { type: _from, ...from } = current;
                const { type: _next, ...rotated } = next;
                input.book.rotated(
                    input.connectionId,
                    {
                        credential: modelOAuthCredentialSchema.parse(rotated),
                        from: modelOAuthCredentialSchema.parse(from),
                    },
                    input.link
                );
                return next;
            }),
        read,
    };
    return store;
}

function piCredentialOf(
    connection: RunnerModelConnection | undefined,
    refusedAccess: string | undefined
) {
    switch (connection?.credential.kind) {
        case 'oauth': {
            const stored = connection.credential.credential;
            const credential: Credential = {
                ...stored,
                ...(stored.access === refusedAccess ? { expires: 0 } : {}),
                type: 'oauth',
            };
            return credential;
        }
        case 'api-key': {
            const credential: Credential = { key: connection.credential.key, type: 'api_key' };
            return credential;
        }
        default:
            return;
    }
}

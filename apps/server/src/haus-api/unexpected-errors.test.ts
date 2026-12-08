import { expect, spyOn, test } from 'bun:test';
import { appProtocolVersion } from '@haus/api';
import { TRPCError } from '@trpc/server';
import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import type { HausContext } from './context.ts';
import { createRouter, publicProcedure } from './trpc.ts';
import { reportHttpProcedureError, unexpectedErrorMessage } from './unexpected-errors.ts';

const failedQuery = new Error(
    'Failed query: insert into "agents" ("id", "brief") values ($1, $2)\nparams: agt_secret,Ship the launch plan',
    { cause: new Error('null value in column "server_id" violates not-null constraint') }
);

const router = createRouter({
    explicit: publicProcedure.mutation(() => {
        throw new TRPCError({
            cause: new Error('provider said no'),
            code: 'INTERNAL_SERVER_ERROR',
            message: 'Computer could not be removed. Try again.',
        });
    }),
    unexpected: publicProcedure.mutation(() => {
        throw failedQuery;
    }),
});

const context = {
    appProtocol: { productVersion: '1.0.0', protocolVersion: appProtocolVersion },
} as HausContext;

async function call(path: string) {
    const response = await fetchRequestHandler({
        createContext: () => context,
        endpoint: '/trpc',
        onError: reportHttpProcedureError,
        req: new Request(`http://localhost/trpc/${path}`, {
            body: '{}',
            headers: { 'content-type': 'application/json' },
            method: 'POST',
        }),
        router,
    });

    return { body: JSON.stringify(await response.json()), status: response.status };
}

test('an unexpected failure reaches the client as a generic message, logged with its reason', async () => {
    const logged = spyOn(console, 'error');

    const { body, status } = await call('unexpected');

    expect(status).toBe(500);
    expect(body).toContain(unexpectedErrorMessage);
    expect(body).not.toContain('Failed query');
    expect(body).not.toContain('agt_secret');
    expect(body).not.toContain('Ship the launch plan');
    expect(body).not.toContain('not-null');
    expect(logged).toHaveBeenCalledWith(
        '[haus] App HTTP procedure failed',
        expect.objectContaining({
            code: 'INTERNAL_SERVER_ERROR',
            detail: 'null value in column "server_id" violates not-null constraint',
            path: 'unexpected',
        })
    );
    logged.mockRestore();
});

test('a message a procedure wrote for people passes through', async () => {
    const logged = spyOn(console, 'error');

    const { body } = await call('explicit');

    expect(body).toContain('Computer could not be removed. Try again.');
    expect(logged).toHaveBeenCalledTimes(0);
    logged.mockRestore();
});

import { expect, test } from 'bun:test';
import { hashComputerSecret } from '../src/computers/service.ts';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';
import { whileServerRowIsHeld } from './server-row-lock.ts';

test('Computer attach queued behind Admin removal reauthorizes before issuance', async () => {
    const harness = await startHausServerHarness();
    const owner = createHausClient(
        harness,
        await harness.humans.mintSessionToken('user_attach_serialize_owner')
    );
    const admin = createHausClient(
        harness,
        await harness.humans.mintSessionToken('user_attach_serialize_admin')
    );
    try {
        const server = await owner.trpc.server.create.mutate({
            displayName: 'Attach Serialize',
            slug: 'attach-serialize',
        });
        const adminHome = await admin.trpc.server.create.mutate({
            displayName: 'Attach Admin Home',
            slug: 'attach-admin-home',
        });
        await harness.sql`
            INSERT INTO server_memberships (id, server_id, user_id, role)
            VALUES (
                'mem_attach_serialize_admin',
                ${server.id},
                ${adminHome.viewerUserId},
                'admin'
            )
        `;
        const session = await createLoginSession(harness, admin);
        const idempotencyKey = `cak_serialize${'x'.repeat(34)}`;
        const input = {
            accessToken: session.accessToken,
            credentialHash: hashComputerSecret('credential-serialize'),
            idempotencyKey,
            slug: server.slug,
        };
        let removal: Promise<unknown> = Promise.resolve();
        let issuance: Promise<Response> = Promise.resolve(new Response());

        await whileServerRowIsHeld(harness.sql, server.id, async (queued) => {
            removal = owner.trpc.member.remove.mutate({
                confirmation: server.slug,
                serverId: server.id,
                userId: adminHome.viewerUserId,
            });
            await queued(1);
            issuance = fetch(new URL('/computer/attach', harness.url), {
                body: JSON.stringify(input),
                headers: { 'content-type': 'application/json' },
                method: 'POST',
            });
            await queued(2);
        });

        await expect(removal).resolves.toMatchObject({ userId: adminHome.viewerUserId });
        const response = await issuance;
        expect(response.status).toBe(403);
        expect(await response.json()).toMatchObject({
            code: 'computer_attachment_wrong_account',
        });
        const [stored] = await harness.sql`
            SELECT count(*)::int AS total
            FROM computers
            WHERE attachment_idempotency_key = ${idempotencyKey}
        `;
        expect(stored.total).toBe(0);
    } finally {
        admin.close();
        owner.close();
        await harness.close();
    }
});

async function createLoginSession(harness: HausServerHarness, client: HausClient) {
    const started = await fetch(new URL('/computer/login', harness.url), {
        body: JSON.stringify({ origin: harness.url.origin }),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
    });
    const grant = (await started.json()) as { deviceCode: string; userCode: string };
    await client.trpc.computer.login.approve.mutate({ userCode: grant.userCode });
    const exchanged = await fetch(new URL('/computer/login/poll', harness.url), {
        body: JSON.stringify({ deviceCode: grant.deviceCode }),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
    });
    expect(exchanged.status).toBe(200);
    return (await exchanged.json()) as { accessToken: string };
}

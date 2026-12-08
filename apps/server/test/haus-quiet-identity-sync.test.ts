import { afterAll, beforeAll, expect, test } from 'bun:test';
import { memberUpdatedTopic } from '../src/realtime/topics.ts';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';
import { captureTopic, settleRealtime } from './realtime-capture.ts';

let harness: HausServerHarness;
let owner: HausClient;
let serverId: string;
let memberId: string;
const capture = captureTopic(memberUpdatedTopic);

beforeAll(async () => {
    harness = await startHausServerHarness();
    owner = createHausClient(harness, await harness.humans.mintSessionToken('cf_quiet_sync'));
    serverId = (
        await owner.trpc.server.create.mutate({ displayName: 'Quiet Sync', slug: 'quiet-sync' })
    ).id;
    [{ user_id: memberId }] = await harness.sql`
        select user_id from server_memberships where server_id = ${serverId}
    `;
});

afterAll(async () => {
    capture.stop();
    owner?.close();
    await harness?.close();
});

const identity = {
    name: 'Quiet Ada',
    timezone: 'America/New_York',
};

test('an identity sync announces only the writes that change the profile', async () => {
    await owner.trpc.member.syncIdentity.mutate({ ...identity, serverId });
    await owner.trpc.member.syncIdentity.mutate({ ...identity, serverId });
    await owner.trpc.member.syncIdentity.mutate({
        ...identity,
        name: 'Someone Else',
        serverId,
        timezone: 'Asia/Tokyo',
    });
    await owner.trpc.member.updateProfile.mutate({
        description: 'Quietly builds precise machines.',
        displayName: 'Quiet Ada',
        serverId,
    });
    await settleRealtime();

    expect(
        capture.events.filter((event) => event.serverId === serverId).map((event) => event.memberId)
    ).toEqual([memberId, memberId]);
});

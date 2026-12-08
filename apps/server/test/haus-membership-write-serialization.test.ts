import { afterAll, beforeAll, expect, test } from 'bun:test';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';
import { whileServerRowIsHeld } from './server-row-lock.ts';
import { startTestTask } from './task-place-fixture.ts';

let harness: HausServerHarness;
let owner: HausClient;
let ownerUserId: string;
let serverId: string;
let allChatId: string;
const slug = 'membership-serialize-hq';

interface Member {
    client: HausClient;
    label: string;
    userId: string;
}

interface QueuedWrite {
    admin?: boolean;
    name: string;
    prepare?: (member: Member) => Promise<string>;
    stored: (member: Member, prepared: string) => Promise<unknown>;
    storedAfter: unknown;
    write: (member: Member, prepared: string) => Promise<unknown>;
}

beforeAll(async () => {
    harness = await startHausServerHarness();
    owner = await signIn('user_membership_serialize_owner', [
        'membership-serialize-owner@haus.test',
    ]);
    const server = await owner.trpc.server.create.mutate({
        displayName: 'Membership Serialize HQ',
        slug,
    });
    serverId = server.id;
    allChatId = server.channels[0].id;
    ownerUserId = await readUserId('user_membership_serialize_owner');
});

afterAll(async () => {
    owner.close();
    await harness.close();
});

const queuedWrites: QueuedWrite[] = [
    {
        admin: true,
        name: 'invitation creation',
        stored: (member) =>
            count('server_invitations', 'email', `queued-${member.label}@haus.test`),
        storedAfter: 0,
        write: (member) =>
            member.client.trpc.invitation.create.mutate({
                email: `queued-${member.label}@haus.test`,
                serverId,
            }),
    },
    {
        name: 'DM creation',
        stored: async (member) =>
            (
                await harness.sql`
                    select count(*)::int as total from chats
                    where kind = 'dm' and ${member.userId} in (dm_member_one_user_id, dm_member_two_user_id)
                `
            )[0].total,
        storedAfter: 0,
        write: (member) =>
            member.client.trpc.chat.ensureDm.mutate({ peerUserId: ownerUserId, serverId }),
    },
    {
        admin: true,
        name: 'invitation revocation',
        prepare: async (member) =>
            (
                await member.client.trpc.invitation.create.mutate({
                    email: `still-live-${member.label}@haus.test`,
                    serverId,
                })
            ).invitation.id,
        stored: async (_member, invitationId) =>
            (
                await harness.sql`select revoked_at from server_invitations where id = ${invitationId}`
            )[0],
        storedAfter: { revoked_at: null },
        write: (member, invitationId) =>
            member.client.trpc.invitation.revoke.mutate({ invitationId, serverId }),
    },
    {
        name: 'Task follow',
        prepare: async (member) => {
            const task = await startTestTask(harness, owner, {
                channelId: allChatId,
                serverId,
                title: 'Follow serialization',
            });
            await member.client.trpc.chat.send.mutate({
                chatId: task.chatId,
                content: 'Follow before removal',
                nonce: 'follow-serialization-reply',
                serverId,
            });
            return task.id;
        },
        stored: (member) => count('task_follows', 'user_id', member.userId),
        storedAfter: 0,
        write: (member, taskId) =>
            member.client.trpc.task.setFollow.mutate({ followed: false, serverId, taskId }),
    },
    {
        name: 'claim update',
        prepare: async () =>
            JSON.stringify(
                (
                    await owner.trpc.claim.create.mutate({
                        chatId: allChatId,
                        content: 'Claim only while membership is current',
                        nonce: 'claim-membership-serialization',
                        serverId,
                    })
                ).claim
            ),
        stored: async (_member, prepared) => {
            const { messageId } = JSON.parse(prepared) as { messageId: string };
            const listed = (await owner.trpc.claim.list.query({ serverId })).claims.find(
                (candidate) => candidate.claim.messageId === messageId
            );
            return listed?.claim.status;
        },
        storedAfter: 'todo',
        write: (member, prepared) => {
            const claim = JSON.parse(prepared) as { messageId: string; version: number };
            return member.client.trpc.claim.update.mutate({
                expectedVersion: claim.version,
                messageId: claim.messageId,
                patch: { status: 'closed' },
                serverId,
            });
        },
    },
    {
        name: 'message send',
        stored: (member) => count('chat_messages', 'nonce', `queued-send-${member.label}`),
        storedAfter: 0,
        write: (member) =>
            member.client.trpc.chat.send.mutate({
                chatId: allChatId,
                content: 'Slipped past removal',
                nonce: `queued-send-${member.label}`,
                serverId,
            }),
    },
    {
        name: 'read marker',
        prepare: async () => {
            await owner.trpc.chat.send.mutate({
                chatId: allChatId,
                content: 'Something to read',
                nonce: 'serialize-readable',
                serverId,
            });
            return '';
        },
        stored: (member) => count('chat_reads', 'reader_user_id', member.userId),
        storedAfter: 0,
        write: (member) =>
            member.client.trpc.chat.markRead.mutate({ chatId: allChatId, sequence: 1, serverId }),
    },
    {
        admin: true,
        name: 'Server rename',
        stored: async () =>
            (await harness.sql`select display_name from servers where id = ${serverId}`)[0],
        storedAfter: { display_name: 'Membership Serialize HQ' },
        write: (member) =>
            member.client.trpc.server.rename.mutate({ displayName: 'Unauthorized', serverId }),
    },
];

test.each(queuedWrites)(
    '$name queued behind removal reauthorizes before it writes',
    async ({ admin, name, prepare, stored, storedAfter, write }) => {
        const member = await addMember(name.toLowerCase().replaceAll(' ', '-'), admin);
        const prepared = (await prepare?.(member)) ?? '';
        let removal: Promise<unknown> = Promise.resolve();
        let attempt: Promise<unknown> = Promise.resolve();

        await whileServerRowIsHeld(harness.sql, serverId, async (queued) => {
            removal = remove(member.userId);
            await queued(1);
            attempt = write(member, prepared);
            await queued(2);
        });

        await expect(removal).resolves.toMatchObject({ userId: member.userId });
        await expect(attempt).rejects.toThrow(/not a member/i);
        expect(await stored(member, prepared)).toEqual(storedAfter);
        member.client.close();
    }
);

test('invitation revocation and acceptance keep the Server-first lock order', async () => {
    const candidate = await signIn('user_membership_serialize_candidate', [
        'membership-serialize-candidate@haus.test',
    ]);
    const created = await owner.trpc.invitation.create.mutate({
        email: 'membership-serialize-candidate@haus.test',
        serverId,
    });
    let revocation: Promise<unknown> = Promise.resolve();
    let acceptance: Promise<unknown> = Promise.resolve();

    await whileServerRowIsHeld(harness.sql, serverId, async (queued) => {
        revocation = owner.trpc.invitation.revoke.mutate({
            invitationId: created.invitation.id,
            serverId,
        });
        await queued(1);
        acceptance = candidate.trpc.invitation.accept.mutate({ token: created.token });
        await queued(2);
    });

    await expect(revocation).resolves.toMatchObject({ status: 'revoked' });
    await expect(acceptance).rejects.toThrow(/no longer available/i);
    candidate.close();
});

test('removal never deadlocks against concurrent reads and sends', async () => {
    const crowd = await Promise.all(
        Array.from({ length: 6 }, (_unused, index) => addMember(`crowd-${index}`))
    );

    const attempts = await Promise.allSettled(
        crowd.flatMap(({ client, userId }, index) => [
            client.trpc.chat.send.mutate({
                chatId: allChatId,
                content: `Crowd ${index}`,
                nonce: `serialize-crowd-${index}`,
                serverId,
            }),
            client.trpc.chat.markRead.mutate({ chatId: allChatId, sequence: 1, serverId }),
            remove(userId),
        ])
    );

    expect(
        attempts.filter(
            (attempt) =>
                attempt.status === 'rejected' && /deadlock/i.test(String(attempt.reason?.message))
        )
    ).toEqual([]);
    await expect(owner.trpc.server.bySlug.query({ slug })).resolves.toMatchObject({
        role: 'owner',
    });
});

async function addMember(label: string, admin = false) {
    const subject = `user_membership_serialize_${label}`;
    const email = `membership-serialize-${label}@haus.test`;
    const client = await signIn(subject, [email]);
    const { token } = await owner.trpc.invitation.create.mutate({ email, serverId });
    await client.trpc.invitation.accept.mutate({ token });
    const userId = await readUserId(subject);
    if (admin) {
        await owner.trpc.member.changeRole.mutate({
            confirmation: slug,
            role: 'admin',
            serverId,
            userId,
        });
    }
    return { client, label, userId } satisfies Member;
}

function remove(userId: string) {
    return owner.trpc.member.remove.mutate({ confirmation: slug, serverId, userId });
}

async function count(table: string, column: string, value: string) {
    const [row] = await harness.sql`
        select count(*)::int as total from ${harness.sql(table)}
        where server_id = ${serverId} and ${harness.sql(column)} = ${value}
    `;
    return row.total as number;
}

async function readUserId(subject: string) {
    const [row] = await harness.sql`select id from users where auth_subject = ${subject}`;
    return row.id as string;
}

async function signIn(subject: string, verifiedEmails: string[]) {
    harness.humans.setVerifiedEmails(subject, verifiedEmails);
    return createHausClient(harness, await harness.humans.mintSessionToken(subject));
}

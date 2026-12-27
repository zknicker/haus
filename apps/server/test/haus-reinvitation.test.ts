import { afterAll, beforeAll, expect, test } from 'bun:test';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';
import { createTestServer } from './server.fixture.ts';

let harness: HausServerHarness;
let owner: HausClient;
let serverId: string;
let channelId: string;
let joinedChatId: string;
const slug = 'return-hq';

beforeAll(async () => {
    harness = await startHausServerHarness();
    owner = await signIn('user_return_owner', ['return-owner@haus.test']);

    const created = await createTestServer(owner, { displayName: 'Return HQ', slug });
    serverId = created.id;
    channelId = created.channels[0].id;

    joinedChatId = 'cht_return_joined';
    await harness.sql`
        insert into chats (id, server_id, kind, name)
        values (${joinedChatId}, ${serverId}, 'channel', 'leadership')
    `;
});

afterAll(async () => {
    await harness.close();
});

test('a re-invited human returns as a Member joined to no channel', async () => {
    const returner = await signIn('user_return_member', ['returner@haus.test']);
    await join(returner, 'returner@haus.test');
    const returnerUserId = await readUserId('user_return_member');

    await owner.trpc.member.changeRole.mutate({
        confirmation: slug,
        role: 'admin',
        serverId,
        userId: returnerUserId,
    });
    await harness.sql`
        insert into channel_members (server_id, chat_id, user_id)
        values (${serverId}, ${joinedChatId}, ${returnerUserId})
    `;
    await returner.trpc.chat.send.mutate({
        chatId: joinedChatId,
        content: 'From my first stint',
        nonce: 'return-1',
        serverId,
    });
    await returner.trpc.chat.markRead.mutate({ chatId: joinedChatId, sequence: 1, serverId });

    const [firstStint] = await harness.sql`
        select joined_at from server_memberships
        where server_id = ${serverId} and user_id = ${returnerUserId}
    `;

    await owner.trpc.member.remove.mutate({
        confirmation: slug,
        serverId,
        userId: returnerUserId,
    });
    await join(returner, 'returner@haus.test');

    const opened = await owner.trpc.member.list.query({ serverId });
    expect(opened.members.find((entry) => entry.userId === returnerUserId)?.role).toBe('member');

    const chats = await returner.trpc.chat.list.query({ serverId });
    expect(
        chats.map(({ id, participantUserIds, unreadCount }) => ({
            id,
            joined: participantUserIds.includes(returnerUserId),
            unreadCount,
        }))
    ).toEqual(
        expect.arrayContaining([
            { id: channelId, joined: false, unreadCount: 0 },
            { id: joinedChatId, joined: false, unreadCount: 0 },
        ])
    );

    const [secondStint] = await harness.sql`
        select joined_at, revoked_at from server_memberships
        where server_id = ${serverId} and user_id = ${returnerUserId}
    `;
    expect(secondStint.revoked_at).toBeNull();
    expect(new Date(secondStint.joined_at).getTime()).toBeGreaterThan(
        new Date(firstStint.joined_at).getTime()
    );

    const messages = await returner.trpc.chat.messages.query({
        chatId: joinedChatId,
        serverId,
    });
    expect(messages.messages.at(0)).toMatchObject({
        author: { kind: 'human', userId: returnerUserId },
        content: 'From my first stint',
    });
});

test('exactly one membership row is ever kept for a returning human', async () => {
    const returnerUserId = await readUserId('user_return_member');
    const [rows] = await harness.sql`
        select count(*)::int as total from server_memberships
        where server_id = ${serverId} and user_id = ${returnerUserId}
    `;

    expect(rows.total).toBe(1);
});

test('a returning human cannot reopen DM history from their former membership stint', async () => {
    const returner = await signIn('user_return_dm', ['return-dm@haus.test']);
    await join(returner, 'return-dm@haus.test');
    const ownerUserId = await readUserId('user_return_owner');
    const returnerUserId = await readUserId('user_return_dm');
    const formerDm = await returner.trpc.chat.ensureDm.mutate({
        peerUserId: ownerUserId,
        serverId,
    });
    const anchor = await owner.trpc.chat.send.mutate({
        chatId: formerDm.id,
        content: 'Private history from the former stint',
        nonce: 'return-dm-anchor',
        serverId,
    });
    await returner.trpc.chat.send.mutate({
        chatId: formerDm.id,
        content: 'Former-stint inline reply',
        nonce: 'return-dm-reply',
        replyToMessageId: anchor.message.id,
        serverId,
    });

    await owner.trpc.member.remove.mutate({
        confirmation: slug,
        serverId,
        userId: returnerUserId,
    });

    await expect(
        owner.trpc.chat.messages.query({ chatId: formerDm.id, serverId })
    ).resolves.toMatchObject({
        messages: [
            { content: 'Private history from the former stint' },
            { content: 'Former-stint inline reply' },
        ],
    });

    await join(returner, 'return-dm@haus.test');

    const visibleAfterReturn = await returner.trpc.chat.list.query({ serverId });
    expect(visibleAfterReturn.map((chat) => chat.id)).not.toContain(formerDm.id);
    await expect(
        returner.trpc.chat.messages.query({ chatId: formerDm.id, serverId })
    ).rejects.toThrow(/participant/i);

    const freshDm = await returner.trpc.chat.ensureDm.mutate({
        peerUserId: ownerUserId,
        serverId,
    });
    expect(freshDm.id).not.toBe(formerDm.id);
    await expect(
        returner.trpc.chat.messages.query({ chatId: freshDm.id, serverId })
    ).resolves.toMatchObject({ messages: [] });

    const preserved = await harness.sql`
        select id from chats
        where server_id = ${serverId}
            and id = ${formerDm.id}
    `;
    expect(preserved).toHaveLength(1);
});

test('reinvitation restores no claim authority from a former stint', async () => {
    const returner = await signIn('user_return_claims', ['return-claims@haus.test']);
    await join(returner, 'return-claims@haus.test');
    const ownerUserId = await readUserId('user_return_owner');
    const returnerUserId = await readUserId('user_return_claims');
    const shared = await owner.trpc.claim.create.mutate({
        chatId: channelId,
        content: 'Shared claim from the former stint',
        nonce: 'return-claim-shared',
        serverId,
    });
    const formerDm = await returner.trpc.chat.ensureDm.mutate({
        peerUserId: ownerUserId,
        serverId,
    });
    const privateClaim = await owner.trpc.claim.create.mutate({
        chatId: formerDm.id,
        content: 'Private claim from the former stint',
        nonce: 'return-claim-private',
        serverId,
    });

    await owner.trpc.member.remove.mutate({
        confirmation: slug,
        serverId,
        userId: returnerUserId,
    });

    await expect(returner.trpc.claim.list.query({ serverId })).rejects.toThrow(/not a member/i);
    await expect(
        returner.trpc.claim.create.mutate({
            chatId: channelId,
            content: 'Forbidden after removal',
            nonce: 'return-claim-forbidden-create',
            serverId,
        })
    ).rejects.toThrow(/not a member/i);
    await expect(
        returner.trpc.claim.promote.mutate({
            messageId: shared.claim.messageId,
            serverId,
        })
    ).rejects.toThrow(/not a member/i);
    await expect(
        returner.trpc.claim.update.mutate({
            expectedVersion: shared.claim.version,
            messageId: shared.claim.messageId,
            patch: { status: 'closed' },
            serverId,
        })
    ).rejects.toThrow(/not a member/i);

    await join(returner, 'return-claims@haus.test');

    const { claims: returnedClaims } = await returner.trpc.claim.list.query({ serverId });
    expect(returnedClaims.map((item) => item.claim.messageId)).toContain(shared.claim.messageId);
    expect(returnedClaims.map((item) => item.claim.messageId)).not.toContain(
        privateClaim.claim.messageId
    );
    await expect(
        returner.trpc.chat.messages.query({
            chatId: privateClaim.claim.chatId,
            serverId,
        })
    ).rejects.toThrow(/participant/i);
});

test('a revoked Server subscription stops delivering to a removed human', async () => {
    const watcher = await signIn('user_return_watcher', ['watcher@haus.test']);
    await join(watcher, 'watcher@haus.test');
    const watcherUserId = await readUserId('user_return_watcher');

    const started = Promise.withResolvers<void>();
    const failed = Promise.withResolvers<unknown>();
    const subscription = watcher.trpc.server.onUpdated.subscribe(
        { serverId },
        { onError: (error) => failed.resolve(error), onStarted: () => started.resolve() }
    );

    await started.promise;
    await owner.trpc.member.remove.mutate({
        confirmation: slug,
        serverId,
        userId: watcherUserId,
    });

    expect(await failed.promise).toMatchObject({
        data: { code: 'FORBIDDEN', hausRefusal: 'membership_lost' },
    });

    subscription.unsubscribe();
    watcher.close();
});

async function join(client: HausClient, email: string) {
    const { token } = await owner.trpc.invitation.create.mutate({ email, serverId });
    await client.trpc.invitation.accept.mutate({ token });
}

async function readUserId(subject: string) {
    const [row] = await harness.sql`
        select id from users where auth_subject = ${subject}
    `;

    return row.id as string;
}

async function signIn(subject: string, verifiedEmails: string[]) {
    harness.humans.setVerifiedEmails(subject, verifiedEmails);

    const token = await harness.humans.mintSessionToken(subject);

    return createHausClient(harness, token);
}

import { beforeAll, expect } from 'bun:test';
import { channelAskFixture } from './channel-ask.fixture.ts';

export function channelRoundsFixture() {
    const ask = channelAskFixture();
    const { channelOf, fixture, personAsks, post, pull, startIdleRun } = ask;
    let forgeChat = '';

    beforeAll(async () => {
        const run = await startIdleRun('forge');
        await personAsks('forge', 'Hello.');
        const [hello] = await pull(run);
        forgeChat = hello?.target ?? '';
    });

    return {
        ...ask,
        askIn,
        askSentry,
        get forgeChat() {
            return forgeChat;
        },
        reply,
        sendToTask,
        waysBack,
    };

    async function sendToTask(run: { token: string }, task: string, body: string, done: boolean) {
        const sent = await fixture.post('/api/agent/tasks/send', run, { body, done, task });
        expect(sent).toMatchObject({ status: 200 });
    }

    async function askSentry(name: string, content: string) {
        const channel = await channelOf(name, ['forge', 'sentry', 'zero']);
        await startIdleRun('sentry');
        await startIdleRun('zero');
        return { channel, ...(await askIn(channel, 'forge', content)) };
    }

    async function askIn(channel: { target: string }, handle: string, content: string) {
        const run = await startIdleRun(handle);
        const asked = await personAsks(handle, content);
        await pull(run);
        const question = await post(run, { content, target: channel.target });
        expect(question.state).toBe('sent');
        return { asked, question };
    }

    async function reply(
        handle: string,
        channel: { target: string },
        replyToMessageId: string,
        content: string
    ) {
        const sent = await post(await startIdleRun(handle), {
            content,
            replyToMessageId,
            target: channel.target,
        });
        expect(sent.state).toBe('sent');
        return sent;
    }

    async function waysBack(run: { token: string }) {
        return (await pull(run)).map(({ askedIn, id }) => [id, askedIn?.messageId ?? null]);
    }
}

import { expect, test } from 'bun:test';
import { installKeptChatViewTestDom } from '../../../test-support/kept-chat-views-harness.tsx';
import { mountCallHook } from '../../../test-support/trpc-call-harness.tsx';
import { testChat } from '../../chats/chat.fixture.ts';
import { useAddAndSend } from './use-add-and-send.ts';

installKeptChatViewTestDom();

const channel = testChat({
    id: 'cht_q4',
    participantAgentIds: ['agt_forge'],
    participantUserIds: ['usr_pat'],
});
const draft = (content: string) => ({ content, mentions: [] });
const zero = draft('[@Forge](agent://agt_forge) and [@Zero](agent://agt_zero), please');

async function open(
    options: { content?: ReturnType<typeof draft>; refused?: boolean },
    answer?: () => unknown
) {
    const sent: string[] = [];
    const mounted = await mountCallHook(
        () =>
            useAddAndSend({
                channel,
                draft: options.content ?? zero,
                refused: options.refused ?? true,
                submit: async () => void sent.push('sent'),
            }),
        answer
    );
    return { ...mounted, sent };
}

test('Add and send adds only who is missing, then sends', async () => {
    const { harness, hook, mounted, sent } = await open({});
    await harness.act(async () => await hook().addAndSend?.());
    expect(harness.calls).toEqual([
        {
            input: {
                agentIds: ['agt_zero'],
                chatId: 'cht_q4',
                serverId: 'server_one',
                userIds: [],
            },
            path: 'chat.addChannelMembers',
            type: 'mutation',
        },
    ]);
    expect(sent).toEqual(['sent']);
    await mounted.unmount();
});

test('nothing is sent when adding them is refused', async () => {
    const { harness, hook, mounted, sent } = await open({}, () => {
        throw new Error('@zero is retired and can’t be added to a channel.');
    });
    await harness.act(async () => await hook().addAndSend?.());
    expect(sent).toEqual([]);
    expect(hook().error?.message).toContain('retired');
    await mounted.unmount();
});

test('it is offered only after that refusal, while the draft still mentions someone outside', async () => {
    const unrefused = await open({ refused: false });
    expect(unrefused.hook().addAndSend).toBeNull();
    await unrefused.mounted.unmount();
    const rewritten = await open({ content: draft('[@Forge](agent://agt_forge), please') });
    expect(rewritten.hook().addAndSend).toBeNull();
    await rewritten.mounted.unmount();
});

import { expect, test } from 'bun:test';
import { advanceSeenCursor } from '../src/agent-delivery/cursors.ts';
import {
    startCleanRun,
    fireNewTrigger,
    readCause,
    pullEvents,
    agentRequest,
    suiteState,
} from './haus-automation-provenance.fixture.ts';

export function registerExplicitCauseOutranksInferenceCases() {
    test('an explicit cause outranks inference and says so', async () => {
        await startCleanRun('run_infer_explicit');
        const fireId = await fireNewTrigger('Explicit beats inference', 'explicit-wins', 'ok');
        await pullEvents();

        const sent = await agentRequest('POST', '/api/agent/messages/send', {
            cause: fireId,
            content: 'Named the fire myself.',
            nonce: 'infer-explicit',
            target: '#all',
        });

        expect(await readCause(sent.body.message?.id ?? '')).toEqual({
            attribution: 'explicit',
            reminder_fire_id: null,
            trigger_fire_id: fireId,
        });
    });

    test('an inline reply answer in the anchor Chat infers its fire', async () => {
        const humanReply = await suiteState.owner.trpc.chat.send.mutate({
            chatId: suiteState.channelId,
            content: 'Context for the inferred answer',
            nonce: 'infer-reply-seed',
            replyToMessageId: suiteState.anchorMessageId,
            serverId: suiteState.serverId,
        });
        await advanceSeenCursor(suiteState.connection.db, {
            agentId: suiteState.agentId,
            chatId: suiteState.channelId,
            sequence: humanReply.message.sequence,
            serverId: suiteState.serverId,
        });
        await startCleanRun('run_infer_reply');
        const fireId = await fireNewTrigger('Answered inline', 'reply-fire', 'ok');
        await pullEvents();

        const sent = await agentRequest('POST', '/api/agent/messages/send', {
            content: 'Answering inline.',
            nonce: 'infer-reply',
            replyToMessageId: suiteState.anchorMessageId,
            target: '#all',
        });
        expect(sent.status).toBe(200);

        expect(await readCause(sent.body.message?.id ?? '')).toEqual({
            attribution: 'inferred',
            reminder_fire_id: null,
            trigger_fire_id: fireId,
        });
    });
}

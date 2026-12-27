import { expect, test } from 'bun:test';
import { formatAgentReferenceTarget, formatUserReferenceTarget } from '@haus/api/rich-references';
import { mentionedOutsiders } from './channel-membership.ts';

const channel = { participantAgentIds: ['agt_forge'], participantUserIds: ['usr_pat'] };
const agent = (id: string) => ({ id: formatAgentReferenceTarget(id), kind: 'agent' });
const user = (id: string) => ({ id: formatUserReferenceTarget(id), kind: 'user' });

test('only mentioned Captains and people outside the channel are left to add, each once', () => {
    expect(
        mentionedOutsiders(channel, [
            agent('agt_forge'),
            agent('agt_zero'),
            agent('agt_zero'),
            user('usr_pat'),
            user('usr_sam'),
            { id: 'chat://cht_ops', kind: 'chat' },
        ])
    ).toEqual({ agentIds: ['agt_zero'], userIds: ['usr_sam'] });
});

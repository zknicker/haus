import { composeCarriedConversation } from '@haus/agent-prompt';
import { readPiConversation } from '../pi/pi-conversation.ts';
import { RuntimeResumeRejectedError } from './resume-rejected.ts';
import type { AgentSessionRecord, AssignedSession } from './session-file.ts';

export async function carriedConversation(input: {
    agentDir: string;
    assigned: AssignedSession;
    previous: AgentSessionRecord | null;
}) {
    const { agentDir, assigned, previous } = input;
    if (
        !previous?.nativeSessionId ||
        previous.harness !== 'pi-durable' ||
        assigned.harness !== 'codex-app-server' ||
        previous.generation !== assigned.generation ||
        previous.modelId !== assigned.modelId
    ) {
        return null;
    }
    const conversation = await readPiConversation(agentDir, previous.nativeSessionId);
    if (!conversation) {
        throw new RuntimeResumeRejectedError(
            'pi-durable',
            'invalid-state',
            `The Pi session store in ${agentDir} holds no conversation.`
        );
    }
    return composeCarriedConversation(conversation);
}

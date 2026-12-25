import { composeCarriedConversation } from '@haus/agent-prompt';
import { readPiConversation } from '../pi/pi-conversation.ts';
import type { AgentSessionRecord, AssignedSession } from './session-file.ts';

export async function carriedConversation(input: {
    agentDir: string;
    assigned: AssignedSession;
    log: (line: string) => void;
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
    try {
        const conversation = await readPiConversation(agentDir, previous.nativeSessionId);
        return conversation ? composeCarriedConversation(conversation) : null;
    } catch (error) {
        input.log(
            `Runner could not carry over the Pi conversation in ${agentDir}: ${String(error)}`
        );
        return null;
    }
}

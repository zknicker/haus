import { copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readPiConversation } from '../pi/pi-conversation.ts';
import { RuntimeResumeRejectedError } from './resume-rejected.ts';
import { type AgentSessionRecord, type AssignedSession, sessionFileName } from './session-file.ts';

export const sessionBeforeMoveName = 'session.before-codex.json';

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
    const history = await readPiConversation(agentDir, previous.nativeSessionId);
    if (!history.summary && history.entries.length === 0) {
        throw new RuntimeResumeRejectedError(
            'pi-durable',
            'invalid-state',
            `The Pi session store in ${agentDir} holds no conversation.`
        );
    }
    await copyFile(join(agentDir, sessionFileName), join(agentDir, sessionBeforeMoveName));
    return history;
}

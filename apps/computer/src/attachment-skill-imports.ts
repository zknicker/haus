import type { AgentSkillImportCommand, AgentSkillImportRecord } from '@haus/api';
import { acceptHostSkillImport, finishHostSkillImport, importHostSkill } from './host-skills.ts';

export function attachmentSkillImports(
    dataRoot: string,
    serverId: string,
    sendFrame: (frame: unknown) => boolean,
    reportComputer: () => Promise<void>
) {
    const sendSkillImportRecord = (record: AgentSkillImportRecord) => {
        sendFrame({ ...record, type: 'agent-skill-import-result' });
    };
    const applyAcceptedSkillImport = async (
        record: Extract<AgentSkillImportRecord, { status: 'accepted' }>
    ) => {
        let settled: AgentSkillImportRecord;
        try {
            const skill = await importHostSkill({
                agentId: record.agentId,
                dataRoot,
                serverId,
                sourceId: record.sourceId,
            });
            settled = await finishHostSkillImport({
                dataRoot,
                record: {
                    agentId: record.agentId,
                    requestId: record.requestId,
                    skill,
                    sourceId: record.sourceId,
                    status: 'applied',
                },
                serverId,
            });
        } catch (error) {
            settled = await finishHostSkillImport({
                dataRoot,
                record: {
                    agentId: record.agentId,
                    error: safeSkillImportError(error),
                    requestId: record.requestId,
                    sourceId: record.sourceId,
                    status: 'failed',
                },
                serverId,
            });
        }
        sendSkillImportRecord(settled);
        await reportComputer();
    };
    const acceptSkillImport = async (command: AgentSkillImportCommand) => {
        const record = await acceptHostSkillImport({
            command,
            dataRoot,
            serverId,
        });
        sendSkillImportRecord(record);
        await reportComputer();
        if (record.status === 'accepted') {
            await applyAcceptedSkillImport(record);
        }
    };
    return { acceptSkillImport, applyAcceptedSkillImport };
}

function safeSkillImportError(error: unknown) {
    const message = error instanceof Error ? error.message : '';
    if (
        message === 'That host skill is no longer available.' ||
        message === 'The imported skill could not be verified.' ||
        /^The Agent already has a skill named "[A-Za-z0-9_-]{1,128}"\.$/u.test(message)
    ) {
        return message;
    }
    return 'The skill could not be imported.';
}

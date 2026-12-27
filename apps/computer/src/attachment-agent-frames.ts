import { browserPolicySchema, type AgentSkillImportCommand } from '@haus/api';
import { handleAgentResetFrame } from './agent-reset-frames.ts';
import { handleAgentRetireFrame } from './agent-retire-frames.ts';
import { handleAgentSkillFileRequest } from './agent-skill-files.ts';
import type { AttachmentDaemonWork } from './attachment-daemon-work.ts';
import { applyBrowserPolicy } from './browser/agent-command.ts';
import { handleBrowserRequest } from './browser/requests.ts';
import { dataRoot } from './computer-cli-context.ts';
import { reportStateError } from './computer-report.ts';
import type { DaemonRuntime } from './daemon-runtime.ts';
import { handleHostSkillFileRequest } from './host-skill-file.ts';
import { parseAgentSkillImportCommand } from './host-skills.ts';
import type { attachmentInvocations } from './invocations/attachment-invocations.ts';
import { parseReminderScriptCommand, runReminderScript } from './reminder-script.ts';
import { handleRepoFolderRequest } from './repos/repo-folder-requests.ts';
import { handleComputerSecretsRequest } from './secrets/requests.ts';
import { handleAgentWorkspaceRequest } from './workspace-files.ts';

interface AgentFrameContext {
    acceptSkillImport: (command: AgentSkillImportCommand) => Promise<void>;
    agentsDir: string;
    browserRoot: string;
    invocations: ReturnType<typeof attachmentInvocations>;
    reportComputer: () => Promise<void>;
    resettingAgents: AttachmentDaemonWork['resettingAgents'];
    retiredAgents: AttachmentDaemonWork['retiredAgents'];
    runtime: DaemonRuntime;
    sendFrame: (frame: unknown) => boolean;
    serverId: string;
    trackWriter: AttachmentDaemonWork['track'];
}

export function handleAttachmentAgentFrame(frame: { type?: string }, context: AgentFrameContext) {
    const {
        acceptSkillImport,
        agentsDir,
        browserRoot,
        invocations,
        reportComputer,
        resettingAgents,
        retiredAgents,
        runtime,
        sendFrame,
        serverId,
        trackWriter,
    } = context;
    if (frame.type === 'browser-policy') {
        applyBrowserPolicy(
            browserRoot,
            browserPolicySchema.safeParse(frame).data?.blockedDomains ?? null
        );
        return;
    }
    if (
        handleAgentRetireFrame(frame, {
            dataRoot,
            fence: invocations.fence,
            onFailure: reportStateError,
            report: reportComputer,
            retiredAgents,
            serverId,
            track: trackWriter,
        })
    ) {
        return;
    }
    const skillImport = parseAgentSkillImportCommand(frame);
    if (skillImport) {
        void trackWriter(acceptSkillImport(skillImport).catch(reportStateError));
        return;
    }
    if (
        handleHostSkillFileRequest(frame, { send: sendFrame, track: trackWriter }) ||
        handleAgentSkillFileRequest(frame, {
            dataRoot,
            refreshReport: reportComputer,
            send: sendFrame,
            serverId,
            track: trackWriter,
        })
    ) {
        return;
    }
    const frameContext = {
        dataRoot,
        refreshReport: reportComputer,
        runtime,
        send: sendFrame,
        serverId,
        track: trackWriter,
    };
    if (
        handleAgentWorkspaceRequest(frame, frameContext) ||
        handleBrowserRequest(frame, { ...frameContext, browserRoot }) ||
        handleComputerSecretsRequest(frame, frameContext) ||
        handleRepoFolderRequest(frame, frameContext)
    ) {
        return;
    }
    if (invocations.receive(frame)) {
        return;
    }
    if (
        handleAgentResetFrame(frame, {
            agentsDir,
            dataRoot,
            report: reportComputer,
            resettingAgents,
            retiredAgents,
            serverId,
            track: trackWriter,
        })
    ) {
        return;
    }
    const reminderScript = parseReminderScriptCommand(frame);
    if (reminderScript) {
        void trackWriter(
            runReminderScript({
                command: reminderScript,
                dataRoot,
                runtime,
                serverId,
            })
                .then((result) => sendFrame(result))
                .catch((error) => {
                    console.error(error instanceof Error ? error.message : error);
                })
        );
    }
}

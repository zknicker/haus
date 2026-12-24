import { adventRouter } from './advent/router.ts';
import { agentRouter } from './agent/router.ts';
import { artifactRouter } from './artifact/router.ts';
import { attachmentRouter } from './attachment/router.ts';
import { automationRouter } from './automation/router.ts';
import { avatarRouter } from './avatar/router.ts';
import { browserRouter } from './browser/router.ts';
import { captainFolderRouter } from './captain-folder/router.ts';
import { chatRouter } from './chat/router.ts';
import { claimRouter } from './claim/router.ts';
import { computerSecretsRouter } from './computer-secrets/router.ts';
import { computerRouter } from './computer/router.ts';
import { decisionRouter } from './decision/router.ts';
import { devServerRouter } from './dev-server/router.ts';
import { devRouter } from './dev/router.ts';
import { driveRouter } from './drive/router.ts';
import { githubRouter } from './github/router.ts';
import { imageGenerationSettingsRouter } from './image-generation-settings/router.ts';
import { imageGenerationRouter } from './image-generation/router.ts';
import { invitationRouter } from './invitation/router.ts';
import { issueRouter } from './issue/router.ts';
import { mcpRouter } from './mcp/router.ts';
import { memberRouter } from './member/router.ts';
import { modelConnectionsRouter } from './model-connections/router.ts';
import { projectRouter } from './project/router.ts';
import { pullRequestRouter } from './pull-request/router.ts';
import { pushRouter } from './push/router.ts';
import { reminderRouter } from './reminder/router.ts';
import { repoRouter } from './repo/router.ts';
import { serverRouter } from './server/router.ts';
import { sessionRouter } from './session/router.ts';
import { statsRouter } from './stats/router.ts';
import { taskCheckoutRouter } from './task-checkout/router.ts';
import { taskKeyRouter } from './task-key/router.ts';
import { taskLabelRouter } from './task-label/router.ts';
import { taskRouter } from './task/router.ts';
import { triggerRouter } from './trigger/router.ts';
import { createRouter } from './trpc.ts';

export const hausRouter = createRouter({
    advent: adventRouter,
    artifact: artifactRouter,
    agent: agentRouter,
    attachment: attachmentRouter,
    automation: automationRouter,
    avatar: avatarRouter,
    browser: browserRouter,
    captainFolder: captainFolderRouter,
    chat: chatRouter,
    computer: computerRouter,
    computerSecrets: computerSecretsRouter,
    decision: decisionRouter,
    devServer: devServerRouter,
    dev: devRouter,
    drive: driveRouter,
    github: githubRouter,
    imageGeneration: imageGenerationRouter,
    imageGenerationSettings: imageGenerationSettingsRouter,
    invitation: invitationRouter,
    issue: issueRouter,
    member: memberRouter,
    mcp: mcpRouter,
    modelConnections: modelConnectionsRouter,
    project: projectRouter,
    pullRequest: pullRequestRouter,
    push: pushRouter,
    reminder: reminderRouter,
    repo: repoRouter,
    server: serverRouter,
    session: sessionRouter,
    stats: statsRouter,
    claim: claimRouter,
    task: taskRouter,
    taskCheckout: taskCheckoutRouter,
    taskKey: taskKeyRouter,
    taskLabel: taskLabelRouter,
    trigger: triggerRouter,
});

export type HausRouter = typeof hausRouter;

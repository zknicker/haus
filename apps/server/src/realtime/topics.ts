import {
    agentContextUpdatedEventSchema,
    agentUpdatedEventSchema,
    artifactUpdatedEventSchema,
    chatLifecycleEventSchema,
    chatReadEventSchema,
    claimChangedEventSchema,
    computerUpdatedEventSchema,
    decisionChangedEventSchema,
    desktopActivityEventSchema,
    devServersChangedEventSchema,
    imageGenerationUpdatedEventSchema,
    invitationUpdatedEventSchema,
    issueCommentedEventSchema,
    issueCreatedEventSchema,
    issueNotifiedEventSchema,
    issueSubscriptionUpdatedEventSchema,
    issueUpdatedEventSchema,
    mcpUpdatedEventSchema,
    memberUpdatedEventSchema,
    messageCreatedEventSchema,
    messageReactionUpdatedEventSchema,
    modelConnectionsUpdatedEventSchema,
    projectUpdatedEventSchema,
    reminderUpdatedEventSchema,
    repoUpdatedEventSchema,
    serverUpdatedEventSchema,
    taskCheckoutsChangedEventSchema,
    taskCreatedEventSchema,
    taskFollowUpdatedEventSchema,
    taskLabelUpdatedEventSchema,
    taskTurnSettledEventSchema,
    taskUpdatedEventSchema,
} from '@haus/api';
import { createTopic } from './topic.ts';

export const messageCreatedTopic = createTopic('message.created', messageCreatedEventSchema);
export const messageReactionUpdatedTopic = createTopic(
    'message.reaction.updated',
    messageReactionUpdatedEventSchema
);
export const chatReadTopic = createTopic('chat.read', chatReadEventSchema);
export const chatLifecycleTopic = createTopic('chat.lifecycle', chatLifecycleEventSchema);
export const claimChangedTopic = createTopic('claim.changed', claimChangedEventSchema);
export const decisionChangedTopic = createTopic('decision.changed', decisionChangedEventSchema);
export const taskLabelUpdatedTopic = createTopic('taskLabel.updated', taskLabelUpdatedEventSchema);
export const imageGenerationUpdatedTopic = createTopic(
    'imageGeneration.updated',
    imageGenerationUpdatedEventSchema
);
export const reminderUpdatedTopic = createTopic('reminder.updated', reminderUpdatedEventSchema);

export const agentUpdatedTopic = createTopic('agent.updated', agentUpdatedEventSchema);
export const agentContextUpdatedTopic = createTopic(
    'agent.context.updated',
    agentContextUpdatedEventSchema
);
export const artifactUpdatedTopic = createTopic('artifact.updated', artifactUpdatedEventSchema);
export const computerUpdatedTopic = createTopic('computer.updated', computerUpdatedEventSchema);
export const desktopActivityTopic = createTopic(
    'computer.desktopActivity',
    desktopActivityEventSchema
);
export const mcpUpdatedTopic = createTopic('mcp.updated', mcpUpdatedEventSchema);
export const repoUpdatedTopic = createTopic('repo.updated', repoUpdatedEventSchema);
export const serverUpdatedTopic = createTopic('server.updated', serverUpdatedEventSchema);
export const memberUpdatedTopic = createTopic('member.updated', memberUpdatedEventSchema);
export const invitationUpdatedTopic = createTopic(
    'invitation.updated',
    invitationUpdatedEventSchema
);
export const modelConnectionsUpdatedTopic = createTopic(
    'modelConnections.updated',
    modelConnectionsUpdatedEventSchema
);

export const projectUpdatedTopic = createTopic('project.updated', projectUpdatedEventSchema);

export const taskCreatedTopic = createTopic('task.created', taskCreatedEventSchema);
export const taskUpdatedTopic = createTopic('task.updated', taskUpdatedEventSchema);
export const taskTurnSettledTopic = createTopic('task.turn.settled', taskTurnSettledEventSchema);
export const taskFollowUpdatedTopic = createTopic(
    'task.follow.updated',
    taskFollowUpdatedEventSchema
);
export const devServersChangedTopic = createTopic(
    'devServer.changed',
    devServersChangedEventSchema
);
export const taskCheckoutsChangedTopic = createTopic(
    'taskCheckout.changed',
    taskCheckoutsChangedEventSchema
);

export const issueCreatedTopic = createTopic('issue.created', issueCreatedEventSchema);
export const issueUpdatedTopic = createTopic('issue.updated', issueUpdatedEventSchema);
export const issueCommentedTopic = createTopic('issue.commented', issueCommentedEventSchema);
export const issueNotifiedTopic = createTopic('issue.notified', issueNotifiedEventSchema);
export const issueSubscriptionUpdatedTopic = createTopic(
    'issue.subscription.updated',
    issueSubscriptionUpdatedEventSchema
);

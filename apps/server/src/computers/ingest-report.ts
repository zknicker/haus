import {
    agentSkillFileResultSchema,
    agentSkillImportResultSchema,
    agentWorkspaceResultSchema,
    browserResultSchema,
    liveActivitySchema,
    liveResultSchema,
    computerDiskReportSchema,
    computerInventoryRefreshResultSchema,
    computerReportSchema,
    computerSecretsResultSchema,
    computerSystemEventReportSchema,
    devServerStopResultSchema,
    hausAgentReportFrameSchema,
    hostSkillFileResultSchema,
    reminderScriptResultSchema,
    repoFolderResultSchema,
    taskCheckoutsReportSchema,
    usageReportSchema,
} from '@haus/api';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import type { InvocationRouter } from '../agent-invocations/invocation-router.ts';
import { ingestProcessExit } from '../agent-invocations/process-exits.ts';
import { ingestDevServers } from '../dev-servers/ingest-dev-servers.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { computerUpdatedTopic } from '../realtime/topics.ts';
import type { AgentThoughts } from '../server-agents/agent-thought.ts';
import { ingestAgentIdleCompaction } from '../server-agents/record-agent-idle-compaction.ts';
import { recordHausAgentState } from '../server-agents/record-haus-agent-state.ts';
import { recordComputerUsage } from '../server-operations/computer-usage.ts';
import type { ServerPostCommitWork } from '../server-post-commit-work.ts';
import { ingestAgentHeld } from './agent-retirement.ts';
import type { ComputerConnections } from './connections.ts';
import { ingestAgentRunFrame } from './ingest-agent-run-frame.ts';
import { ingestBackgroundWorkFrame } from './ingest-background-work.ts';
import { ingestExecutionJournalUpload } from './ingest-execution-journal.ts';
import { ingestUpdateProgress } from './ingest-update-progress.ts';
import { recordComputerInventory, recordInvalidComputerInventory } from './record-inventory.ts';
import { recordComputerManagementEvents } from './service.ts';

function handleLiveReport(
    connections: ComputerConnections,
    computerId: string,
    serverId: string,
    frame: unknown
) {
    if (frame && typeof frame === 'object' && 'type' in frame) {
        if (frame.type === 'live-result') {
            const result = liveResultSchema.safeParse(frame);
            if (result.success) {
                connections.screens.accept(computerId, result.data);
            }
            return true;
        }
        if (frame.type === 'live-activity') {
            const activity = liveActivitySchema.safeParse(frame);
            if (activity.success) {
                connections.screens.report(serverId, computerId, activity.data);
            }
            return true;
        }
    }
    return false;
}
export async function ingestReport(
    db: HausDatabase,
    connections: ComputerConnections,
    delivery: AgentDelivery,
    computerId: string,
    serverId: string,
    ordinary: boolean,
    raw: string,
    postCommitWork: ServerPostCommitWork,
    thoughts: AgentThoughts,
    invocations: InvocationRouter
) {
    let frame: unknown;
    try {
        frame = JSON.parse(raw);
    } catch {
        return;
    }

    if (ordinary && handleLiveReport(connections, computerId, serverId, frame)) {
        return;
    }
    if (await ingestUpdateProgress(db, connections, { computerId, frame, serverId })) {
        return;
    }
    if (!ordinary) {
        return;
    }

    if (
        (await invocations.ingestComputerFrame(computerId, frame)) ||
        (await ingestProcessExit(db, delivery, {
            acknowledge: (ack) => connections.send(computerId, ack),
            computerId,
            frame,
            serverId,
        })) ||
        (await ingestAgentHeld(db, connections, { computerId, frame, serverId })) ||
        (await ingestExecutionJournalUpload(db, {
            acknowledge: (ack) => connections.send(computerId, ack),
            frame,
            writer: { computerId, kind: 'computer', serverId },
        })) ||
        (await ingestAgentRunFrame(
            db,
            { computerId, frame, serverId },
            thoughts,
            postCommitWork
        )) ||
        (await ingestAgentIdleCompaction(db, computerId, frame))
    ) {
        return;
    }

    const reminderScript = reminderScriptResultSchema.safeParse(frame);
    if (reminderScript.success) {
        await delivery.onReminderScriptResult(computerId, reminderScript.data);
        return;
    }

    if (
        await ingestBackgroundWorkFrame(db, delivery, { computerId, connections, frame, serverId })
    ) {
        return;
    }
    if (
        acceptComputerReply(connections, computerId, frame) ||
        acceptTaskCheckouts(connections, { computerId, frame, serverId }) ||
        (await ingestDevServers(db, connections, { computerId, frame, serverId }))
    ) {
        return;
    }

    await recordComputerReport(db, connections, computerId, serverId, frame);
}

function acceptTaskCheckouts(
    connections: Pick<ComputerConnections, 'taskCheckouts'>,
    { computerId, frame, serverId }: { computerId: string; frame: unknown; serverId: string }
) {
    const parsed = taskCheckoutsReportSchema.safeParse(frame);
    if (parsed.success) {
        connections.taskCheckouts.report(serverId, computerId, parsed.data.checkouts);
    }
    return parsed.success;
}

async function recordComputerReport(
    db: HausDatabase,
    connections: ComputerConnections,
    computerId: string,
    serverId: string,
    frame: unknown
) {
    const disk = computerDiskReportSchema.safeParse(frame);
    if (disk.success) {
        if (connections.reportDisk(computerId, disk.data.disk)) {
            computerUpdatedTopic.announce({ computerId, serverId });
        }
        return;
    }

    if (await recordStateReport(db, computerId, serverId, frame)) {
        computerUpdatedTopic.announce({ computerId, serverId });
    }
}

async function recordStateReport(
    db: HausDatabase,
    computerId: string,
    serverId: string,
    frame: unknown
) {
    const usage = usageReportSchema.safeParse(frame);
    if (usage.success) {
        return await recordComputerUsage(db, { computerId, serverId, usage: usage.data.usage });
    }

    const systemEvents = computerSystemEventReportSchema.safeParse(frame);
    if (systemEvents.success) {
        return await recordComputerManagementEvents(
            db,
            computerId,
            serverId,
            systemEvents.data.events
        );
    }

    const hausAgentReport = hausAgentReportFrameSchema.safeParse(frame);
    if (hausAgentReport.success) {
        return await recordHausAgentState(db, computerId, hausAgentReport.data.agents);
    }

    const report = computerReportSchema.safeParse(frame);
    if (!report.success) {
        if (
            typeof frame === 'object' &&
            frame !== null &&
            'type' in frame &&
            frame.type === 'report' &&
            'inventory' in frame
        ) {
            return await recordInvalidComputerInventory(db, computerId);
        }
        return false;
    }
    return await recordComputerInventory(db, computerId, report.data.inventory);
}

function acceptComputerReply(connections: ComputerConnections, computerId: string, frame: unknown) {
    const inventoryRefresh = computerInventoryRefreshResultSchema.safeParse(frame);
    if (inventoryRefresh.success) {
        connections.inventoryRefresh.accept(computerId, inventoryRefresh.data);
        return true;
    }
    const repoFolder = repoFolderResultSchema.safeParse(frame);
    if (repoFolder.success) {
        connections.repoFolders.accept(computerId, repoFolder.data);
        return true;
    }
    const devServerStop = devServerStopResultSchema.safeParse(frame);
    if (devServerStop.success) {
        connections.devServerStops.accept(computerId, devServerStop.data);
        return true;
    }
    const skillImport = agentSkillImportResultSchema.safeParse(frame);
    if (skillImport.success) {
        connections.acceptSkillImport(computerId, skillImport.data);
        return true;
    }

    const hostSkillFile = hostSkillFileResultSchema.safeParse(frame);
    if (hostSkillFile.success) {
        connections.hostSkillFiles.accept(computerId, hostSkillFile.data);
        return true;
    }

    const skillFile = agentSkillFileResultSchema.safeParse(frame);
    if (skillFile.success) {
        connections.acceptSkillFileResult(computerId, skillFile.data);
        return true;
    }

    const workspace = agentWorkspaceResultSchema.safeParse(frame);
    if (workspace.success) {
        connections.acceptWorkspaceResult(computerId, workspace.data);
        return true;
    }

    const browser = browserResultSchema.safeParse(frame);
    if (browser.success) {
        connections.acceptBrowserResult(computerId, browser.data);
        return true;
    }

    const secrets = computerSecretsResultSchema.safeParse(frame);
    if (secrets.success) {
        connections.secrets.accept(computerId, secrets.data);
        return true;
    }

    return false;
}

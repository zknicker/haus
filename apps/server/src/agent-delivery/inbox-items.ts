import type {
    AgentInboxItem,
    AgentTaskContext,
    HausAgentMessage,
    PullRequestChange,
} from '@haus/api';
import { and, eq, inArray } from 'drizzle-orm';
import {
    messageSelection,
    targetForChat as targetForAgentChat,
    toAgentMessages,
} from '../agent-api/message-view.ts';
import { replyTarget } from '../agent-api/resolve-target.ts';
import { listMessageClaimMap } from '../claims/claim-shape.ts';
import { parsePullRequestChangeKey } from '../github/pull-request-change.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatMessagesTable } from '../postgres/schema.ts';
import { readAskedIn } from './asked-in.ts';
import { chatOf } from './inbox-lanes.ts';
import { inboxSender } from './inbox-sender.ts';
import { visibleInsight } from './pending-insight.ts';
import type * as store from './store.ts';
import { readTaskContexts, withoutVisibleTasks } from './task-context.ts';

export async function buildInboxItems(
    db: HausDatabase,
    rows: store.InboxItemRow[],
    drainAgentId?: string
) {
    const serverId = rows[0]?.serverId;
    const messageIds = rows.map((row) => row.dedupeKey).filter((id) => id.startsWith('msg_'));
    const messageRows =
        serverId && messageIds.length > 0
            ? await db
                  .select(messageSelection)
                  .from(chatMessagesTable)
                  .where(
                      and(
                          eq(chatMessagesTable.serverId, serverId),
                          inArray(chatMessagesTable.id, messageIds)
                      )
                  )
            : [];
    const apiMessages = serverId ? await toAgentMessages(db, serverId, messageRows) : [];
    const apiMessageById = new Map(apiMessages.map((message) => [message.id, message]));
    const sequenceByMessageId = new Map(
        messageRows.map((message) => [message.id, message.sequence])
    );
    const claimByMessage = serverId
        ? await listMessageClaimMap(
              db,
              serverId,
              rows.map((row) => row.dedupeKey)
          )
        : new Map();
    const taskContexts = drainAgentId
        ? await withoutVisibleTasks(db, {
              agentId: drainAgentId,
              contexts: await readTaskContexts(db, rows),
              rows,
          })
        : new Map<string, AgentTaskContext>();
    const [first] = rows;
    const askedInByMessage = first ? await readAskedIn(db, { ...first, messageIds }) : undefined;
    const targetByChatId = new Map<string, string>();
    for (const chatId of new Set(rows.map(chatOf))) {
        targetByChatId.set(
            chatId,
            serverId ? await targetForAgentChat(db, serverId, chatId) : '#unknown'
        );
    }
    const items = [];
    for (const row of rows) {
        const apiMessage = apiMessageById.get(row.dedupeKey);
        const chatTarget = targetByChatId.get(chatOf(row)) ?? '#unknown';
        const content = row.dedupeKey.startsWith('trf_insight_')
            ? await visibleInsight(db, row)
            : row.content;
        items.push(
            toInboxItem(
                { ...row, content },
                {
                    apiMessage,
                    askedIn: askedInByMessage?.get(row.dedupeKey),
                    pullRequestNotice:
                        row.source === 'pull_request' ? requirePullRequestNotice(row) : undefined,
                    sequence: sequenceByMessageId.get(row.dedupeKey) ?? 1,
                    target: apiMessage ? replyTarget(apiMessage, chatTarget) : chatTarget,
                    claim: claimByMessage.get(row.dedupeKey),
                    taskContext: taskContexts.get(row.id),
                }
            )
        );
    }
    return items;
}

interface InboxItemFacets {
    apiMessage: HausAgentMessage | undefined;
    askedIn: AgentInboxItem['askedIn'];
    claim: AgentInboxItem['claim'];
    pullRequestNotice: PullRequestChange | undefined;
    sequence: number;
    target: string;
    taskContext: AgentTaskContext | undefined;
}

function toInboxItem(row: store.InboxItemRow, facets: InboxItemFacets) {
    const { apiMessage, pullRequestNotice, target } = facets;
    const attention = Boolean(pullRequestNotice);
    const sender = inboxSender({
        attention,
        message: apiMessage,
        source: row.dedupeKey.startsWith('trf_insight_') ? 'insight' : row.source,
        target,
    });
    const senderTimezone = sender.senderType === 'human' ? apiMessage?.sender.timezone : undefined;
    return {
        ...messageFacets(apiMessage),
        ...(row.addressedReason ? { addressed: true, addressedReason: row.addressedReason } : {}),
        ...(facets.askedIn ? { askedIn: facets.askedIn } : {}),
        ...(pullRequestNotice ? { pullRequestNotice } : {}),
        ...(row.mentioned ? { mentioned: true } : {}),
        ...(facets.claim ? { claim: facets.claim } : {}),
        ...(facets.taskContext ? { taskContext: facets.taskContext } : {}),
        ...sender,
        ...(senderTimezone ? { senderTimezone } : {}),
        chatId: chatOf(row),
        content: row.content,
        createdAt: row.createdAt.toISOString(),
        id: row.dedupeKey,
        sequence: attention ? 0 : facets.sequence,
        target,
    } satisfies AgentInboxItem;
}

function messageFacets(apiMessage: HausAgentMessage | undefined) {
    if (!apiMessage) {
        return {};
    }
    return {
        message: apiMessage,
        ...(apiMessage.reply ? { reply: apiMessage.reply } : {}),
        ...(apiMessage.sender.description
            ? { senderDescription: apiMessage.sender.description }
            : {}),
    };
}

function requirePullRequestNotice(row: store.InboxItemRow) {
    const change = parsePullRequestChangeKey(row.dedupeKey);
    if (!change) {
        throw new PullRequestNoticeKeyError(row.dedupeKey);
    }
    return change;
}

class PullRequestNoticeKeyError extends Error {
    override readonly name = 'PullRequestNoticeKeyError';

    constructor(dedupeKey: string) {
        super(`Pull request notice ${dedupeKey} names no change.`);
    }
}

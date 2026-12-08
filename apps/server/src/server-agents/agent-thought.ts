import {
    type AgentThoughtEvent,
    type AgentThoughtFrame,
    agentThoughtFrameSchema,
    condenseThoughtLocally,
    createJournalRedactor,
    hasMaskedCredential,
    maskCredentialDisclosures,
    thoughtRequestExcerpt,
} from '@haus/api';
import { and, eq } from 'drizzle-orm';
import {
    readActiveRunEngagements,
    readActiveRunRequest,
} from '../agent-delivery/chat-engagement.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentDeliveryTable, agentsTable } from '../postgres/schema.ts';
import type { ServerPostCommitWork } from '../server-post-commit-work.ts';
import type { ThoughtSource, ThoughtSummarizer } from './agent-thought-summarizer.ts';
import { phraseForChats } from './thought-announcement.ts';
import { createThoughtCadence, thoughtFindingRank } from './thought-cadence.ts';
import { isHousekeepingThought } from './thought-housekeeping.ts';
import { judgeThoughtLine, type PhrasedThought } from './thought-novelty.ts';
import { createThoughtPreviousLines } from './thought-previous-lines.ts';

interface ThoughtFrameInput {
    computerId: string;
    frame: unknown;
    serverId: string;
}

/** Computer thought frames (ADR 0036): admitted, phrased, announced, never stored. */
export interface AgentThoughts {
    endRun(runId: string): void;
    ingest(
        db: HausDatabase,
        input: ThoughtFrameInput,
        background: Pick<ServerPostCommitWork, 'run'>
    ): Promise<boolean>;
    phrase(frame: AgentThoughtFrame, context?: ThoughtContext): Promise<PhrasedThought | null>;
}

interface SummaryContext {
    previous?: readonly string[];
    request?: string;
    requester?: string;
}

interface ThoughtContext {
    previous?: readonly string[];
    request?: string | null;
    requester?: string | null;
}

export function createAgentThoughts(options: {
    now?: () => number;
    schedule?: (run: () => void, ms: number) => () => void;
    summarizer: ThoughtSummarizer | null;
}): AgentThoughts {
    const now = options.now ?? Date.now;
    const cadence = createThoughtCadence({ now, schedule: options.schedule });
    const previousLines = createThoughtPreviousLines(now);
    const phrase = async (
        frame: AgentThoughtFrame,
        { previous, request, requester }: ThoughtContext = {}
    ) => {
        const context = {
            ...(request ? { request } : {}),
            ...(requester ? { requester } : {}),
            ...(previous && previous.length > 0 ? { previous } : {}),
        };
        const line = await phraseOnce(frame, context);
        return line
            ? judgeThoughtLine(line, {
                  finding: frame.kind === 'action' && Boolean(frame.result),
                  previous: previous ?? [],
                  request,
              })
            : null;
    };
    const phraseOnce = async (
        received: AgentThoughtFrame,
        context: SummaryContext
    ): Promise<PhrasedThought | null> => {
        const frame = maskThoughtFrame(received);
        const summary = await options.summarizer?.summarize(thoughtSource(frame, context));
        if (summary) {
            return summary.kind === 'phrase'
                ? { stream: summary.stream, text: summary.text }
                : null;
        }
        if (frame.kind === 'action') {
            return null;
        }
        const source = frame.kind === 'phrase' ? frame.text : frame.reasoning;
        if (hasMaskedCredential(source) || isHousekeepingThought(source)) {
            return null;
        }
        const text =
            frame.kind === 'phrase'
                ? frame.text
                : condenseThoughtLocally(frame.reasoning, context.requester);
        return text ? { stream: 'new', text } : null;
    };

    return {
        endRun: (runId) => cadence.endRun(runId),
        async ingest(db, input, background) {
            const parsed = agentThoughtFrameSchema.safeParse(input.frame);
            if (!parsed.success) {
                return false;
            }
            const frame = parsed.data;
            const events = await admitComputerAgentThought(db, { ...input, frame });
            if (events.length === 0) {
                return true;
            }
            const { messageId, request, requester } = await readRunRequest(
                db,
                input.serverId,
                frame
            );
            const run = { agentId: frame.agentId, runId: frame.runId, serverId: input.serverId };
            cadence.offer(
                { request: messageId ?? '', run: frame.runId },
                {
                    current: async () =>
                        messageId !== null &&
                        (await readActiveRunRequest(db, run))?.id === messageId,
                    phrase: () =>
                        phraseForChats({
                            events,
                            phrase: (previous) => phrase(frame, { previous, request, requester }),
                            previousLines,
                            scope: { computerId: input.computerId, requestId: messageId },
                        }),
                    rank: frameRank(frame),
                    run: (task) => void background.run('agent-thought.announce', task),
                }
            );
            return true;
        },
        phrase,
    };
}

function frameRank(frame: AgentThoughtFrame): number {
    if (frame.kind !== 'action') {
        return 1;
    }
    return frame.result ? thoughtFindingRank : 0;
}

const redactTokenShapes = createJournalRedactor([]);

function maskThoughtText(text: string) {
    return maskCredentialDisclosures(redactTokenShapes(text));
}

function maskThoughtFrame(frame: AgentThoughtFrame) {
    const masked: AgentThoughtFrame =
        frame.kind === 'action'
            ? {
                  ...frame,
                  action: maskThoughtText(frame.action),
                  ...(frame.result ? { result: maskThoughtText(frame.result) } : {}),
              }
            : frame.kind === 'phrase'
              ? { ...frame, text: maskThoughtText(frame.text) }
              : { ...frame, reasoning: maskThoughtText(frame.reasoning) };
    return masked;
}

function thoughtSource(frame: AgentThoughtFrame, context: SummaryContext): ThoughtSource {
    switch (frame.kind) {
        case 'action':
            return {
                action: frame.action,
                kind: 'action',
                ...(frame.result ? { result: frame.result } : {}),
                ...context,
            };
        case 'phrase':
            return { kind: 'title', title: frame.text, ...context };
        default:
            return { kind: 'reasoning', reasoning: frame.reasoning, ...context };
    }
}

async function readRunRequest(
    db: HausDatabase,
    serverId: string,
    frame: AgentThoughtFrame
): Promise<{ messageId: string | null; request: string | null; requester: string | null }> {
    const row = await readActiveRunRequest(db, {
        agentId: frame.agentId,
        runId: frame.runId,
        serverId,
    });
    return {
        messageId: row?.id ?? null,
        request: row ? thoughtRequestExcerpt(row.content) : null,
        requester: row?.requester ?? null,
    };
}

export type AdmittedAgentThought = Omit<AgentThoughtEvent, 'text'>;

export async function admitComputerAgentThought(
    db: HausDatabase,
    input: { computerId: string; frame: AgentThoughtFrame; serverId: string }
): Promise<AdmittedAgentThought[]> {
    const [row] = await db
        .select({
            acceptedAt: agentDeliveryTable.acceptedAt,
            activeRunComputerId: agentDeliveryTable.activeRunComputerId,
            activeRunId: agentDeliveryTable.activeRunId,
        })
        .from(agentsTable)
        .innerJoin(agentDeliveryTable, eq(agentDeliveryTable.agentId, agentsTable.id))
        .where(
            and(
                eq(agentsTable.serverId, input.serverId),
                eq(agentsTable.id, input.frame.agentId),
                eq(agentsTable.computerId, input.computerId)
            )
        )
        .limit(1);
    if (
        row?.activeRunComputerId !== input.computerId ||
        row.activeRunId !== input.frame.runId ||
        row.acceptedAt === null
    ) {
        return [];
    }
    const engagements = await readActiveRunEngagements(db, {
        agentId: input.frame.agentId,
        runId: input.frame.runId,
        serverId: input.serverId,
    });
    return engagements.map((engagement) => ({
        agentId: input.frame.agentId,
        at: input.frame.at,
        chatId: engagement.chatId,
        runId: input.frame.runId,
        serverId: input.serverId,
    }));
}

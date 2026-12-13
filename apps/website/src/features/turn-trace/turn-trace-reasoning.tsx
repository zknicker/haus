import type { AgentExecutionJournalReasoning } from '@haus/api';
import { BrainIcon } from '@hugeicons-pro/core-stroke-rounded';
import { parseThinkingSummary } from '../chats/chat-transcript-system-step.tsx';
import { messagePreviewLine } from '../chats/message-preview-line.ts';
import { ReferenceMarkdown } from '../mentions/reference-markdown.tsx';
import { type TraceBar, TraceBody } from './turn-trace-grid.tsx';
import { TraceDisclosure, TraceLine, TraceRow } from './turn-trace-row.tsx';
import type { TurnTraceTiming } from './turn-trace-timing.ts';

export function TurnTraceReasoning({
    isStreaming = false,
    reasoning,
    timing,
}: {
    isStreaming?: boolean;
    reasoning: AgentExecutionJournalReasoning;
    timing: TurnTraceTiming;
}) {
    const { body, title } = readReasoning(reasoning.text);
    const cells = {
        bars: [
            {
                kind: 'thinking',
                status: isStreaming ? 'running' : 'completed',
                timing,
            } satisfies TraceBar,
        ],
        line: (
            <TraceLine
                detail={body ? messagePreviewLine(body) : null}
                icon={BrainIcon}
                isQuiet
                isRunning={isStreaming}
                label={title ?? 'Thought'}
                tone="thinking"
            />
        ),
        timing,
    };

    if (!(body || reasoning.truncated)) {
        return <TraceRow {...cells} />;
    }
    return (
        <TraceDisclosure {...cells}>
            <TraceBody>
                <div className="grid max-w-prose min-w-0 justify-items-start gap-1">
                    {body ? (
                        <ReferenceMarkdown
                            className="chat-markdown text-muted text-sm"
                            content={body}
                        />
                    ) : null}
                    {reasoning.truncated ? <p className="text-muted text-sm">(truncated)</p> : null}
                </div>
            </TraceBody>
        </TraceDisclosure>
    );
}

export function readReasoning(text: string) {
    const trimmed = text.trim();
    const summary = parseThinkingSummary(trimmed);
    if (summary.description === trimmed) {
        return { body: trimmed, title: null } satisfies {
            body: string | null;
            title: string | null;
        };
    }
    return { body: summary.description ?? null, title: summary.label } satisfies {
        body: string | null;
        title: string | null;
    };
}

import { WidgetArtifactCard } from '../../chats/artifact-card.tsx';
import { splitArtifactFences } from '../../chats/artifact-fences.ts';
import { ArtifactPanelOpenProvider } from '../../chats/artifact-panel-context.tsx';
import { ChatMarkdownText } from '../../chats/chat-markdown-text.tsx';
import type { HausResourceTarget } from '../../chats/haus-resource-link.ts';
import type { Mention, ReferenceActivation } from '../../mentions/mention-types.ts';

export function ArtifactMessage({
    agentId,
    content,
    mentions,
    onOpenArtifact,
    onReferenceActivate,
}: {
    agentId: string;
    content: string;
    mentions?: readonly Mention[];
    onOpenArtifact: (target: HausResourceTarget) => void;
    onReferenceActivate?: ReferenceActivation;
}) {
    const segments = splitArtifactFences(content);
    const pages = segments.filter((segment) => segment.kind === 'page');

    return (
        <ArtifactPanelOpenProvider agentId={agentId} onOpen={onOpenArtifact}>
            <div className="flex min-w-0 flex-col gap-3">
                {segments.map((segment) =>
                    segment.kind === 'text' ? (
                        <ChatMarkdownText
                            content={segment.text}
                            key={segment.key}
                            mentions={sliceMentions(mentions, segment.start, segment.end)}
                            onReferenceActivate={onReferenceActivate}
                        />
                    ) : null
                )}
            </div>
            {pages.length > 0 ? (
                <div className="mt-1.5 flex min-w-0 flex-col gap-1.5">
                    {pages.map((segment) => (
                        <WidgetArtifactCard key={segment.key} props={segment.props} />
                    ))}
                </div>
            ) : null}
        </ArtifactPanelOpenProvider>
    );
}

function sliceMentions(mentions: readonly Mention[] | undefined, start: number, end: number) {
    return mentions
        ?.filter((mention) => mention.start >= start && mention.end <= end)
        .map((mention) => ({
            ...mention,
            end: mention.end - start,
            start: mention.start - start,
        }));
}

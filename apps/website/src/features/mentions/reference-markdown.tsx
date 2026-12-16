import { parseIssueCode, readMarkdownSpans } from '@haus/api';
import { Markdown } from '@heroui-pro/react/markdown';
import * as React from 'react';
import { MarkdownCodeBlock } from '../../components/code/markdown-code-block.tsx';
import { escapeBareOrderedMarkers } from '../chats/bare-ordered-marker.ts';
import { isDriveCitationHref } from '../chats/drive-citation-link.ts';
import { parseHausResourceLink } from '../chats/haus-resource-link.ts';
import { amazonMarkdownComponents } from './amazon-markdown-components.tsx';
import { areMentionsEqual, readMentionsFromMarkdown } from './mention-metadata.ts';
import type { Mention, ReferenceActivation } from './mention-types.ts';
import {
    ContextLink,
    type PreparedLink,
    ReferenceLinksContext,
    WideTable,
} from './reference-link.tsx';

const referenceOrigin = 'https://references.haus.invalid';

interface ReferenceMarkdownProps {
    chatId?: string;
    className?: string;
    content: string;
    mentions?: readonly Mention[];
    onReferenceActivate?: ReferenceActivation;
    previewReferences?: boolean;
    serverId?: string;
}

export const ReferenceMarkdown = React.memo(
    ({
        className,
        chatId,
        content,
        mentions,
        onReferenceActivate,
        previewReferences,
        serverId,
    }: ReferenceMarkdownProps) => {
        const prepared = prepareMarkdownReferences(content, mentions);
        const links = React.useMemo(
            () => ({
                chatId,
                links: prepared.links,
                onReferenceActivate,
                previewReferences,
                serverId,
            }),
            [chatId, prepared.links, onReferenceActivate, previewReferences, serverId]
        );
        const components = React.useMemo(
            () => ({
                ...amazonMarkdownComponents(serverId),
                a: ContextLink,
                pre: MarkdownCodeBlock,
                table: WideTable,
            }),
            [serverId]
        );

        return (
            <ReferenceLinksContext value={links}>
                <Markdown className={className} components={components} data-selectable-text="">
                    {escapeBareOrderedMarkers(prepared.content)}
                </Markdown>
            </ReferenceLinksContext>
        );
    },
    (previous, next) =>
        previous.className === next.className &&
        previous.chatId === next.chatId &&
        previous.content === next.content &&
        areMentionsEqual(previous.mentions, next.mentions) &&
        previous.onReferenceActivate === next.onReferenceActivate &&
        previous.previewReferences === next.previewReferences &&
        previous.serverId === next.serverId
);

ReferenceMarkdown.displayName = 'ReferenceMarkdown';

interface MarkdownReferenceEdit {
    end: number;
    link: PreparedLink;
    linkText: (token: string) => string;
    start: number;
}

export function prepareMarkdownReferences(content: string, suppliedMentions?: readonly Mention[]) {
    const mentions = suppliedMentions ?? readMentionsFromMarkdown(content);
    const links = new Map<string, PreparedLink>();
    const spans = readMarkdownSpans(content);
    const edits: MarkdownReferenceEdit[] = [
        ...linkEdits(content, mentions, spans.links),
        ...issueEdits(content, spans),
        ...bareMentionEdits(content, mentions),
    ].sort((left, right) => left.start - right.start);
    let cursor = 0;
    let preparedContent = '';

    for (const edit of edits) {
        if (edit.start < cursor) {
            continue;
        }
        const token = `${referenceOrigin}/${links.size}`;
        preparedContent += content.slice(cursor, edit.start);
        preparedContent += edit.linkText(token);
        cursor = edit.end;
        links.set(token, edit.link);
    }

    preparedContent += content.slice(cursor);
    return { content: preparedContent, links };
}

function issueEdits(content: string, spans: ReturnType<typeof readMarkdownSpans>) {
    const edits: MarkdownReferenceEdit[] = [];
    for (const match of content.matchAll(/(?<![\w/@#=?-])[A-Z][A-Z0-9]+-\d+(?![\w/-])/gu)) {
        const start = match.index;
        const code = match[0];
        if (
            !parseIssueCode(code) ||
            spans.links.some((link) => link.start <= start && start < link.end) ||
            spans.code.some((block) => block.start <= start && start < block.end)
        ) {
            continue;
        }
        edits.push({
            start,
            end: start + code.length,
            link: { kind: 'issue', code },
            linkText: (token) => '[' + code + '](' + token + ')',
        });
    }
    return edits;
}
function linkEdits(
    content: string,
    mentions: readonly Mention[],
    links: ReturnType<typeof readMarkdownSpans>['links']
) {
    const mentionsByStart = new Map(mentions.map((mention) => [mention.start, mention]));
    return links.flatMap(({ end, labelEnd, start, url }) => {
        const reference = mentionsByStart.get(start);
        const resource = parseHausResourceLink(url) || isDriveCitationHref(url);
        if (!(reference || resource)) {
            return [];
        }
        return [
            {
                end,
                link: reference
                    ? ({ kind: 'reference', reference } as const)
                    : ({ href: url, kind: 'resource' } as const),
                linkText: (token: string) => `${content.slice(start, labelEnd + 1)}(${token})`,
                start,
            },
        ];
    });
}

function bareMentionEdits(content: string, mentions: readonly Mention[]) {
    return mentions
        .filter((mention) => mention.kind === 'task' && !content.startsWith('[', mention.start))
        .map<MarkdownReferenceEdit>((reference) => ({
            end: reference.end,
            link: { kind: 'reference', reference },
            linkText: (token: string) => `[${reference.text}](${token})`,
            start: reference.start,
        }));
}

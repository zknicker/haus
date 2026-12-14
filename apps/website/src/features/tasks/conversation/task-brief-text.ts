import { messagePreviewLine } from '../../chats/message-preview-line.ts';

const previewCharacters = 320;
const previewLines = 6;
const sentenceBoundary = new Intl.Segmenter(undefined, { granularity: 'sentence' });

export function briefPreview(content: string) {
    if (content.length <= previewCharacters && content.split('\n').length <= previewLines) {
        return null;
    }
    const opening = content.trimStart().split(/\n\s*\n/u, 1)[0] ?? '';
    const line = messagePreviewLine(opening);
    return line.length > previewCharacters
        ? (sentenceBoundary.segment(line).containing(0)?.segment.trimEnd() ?? line)
        : line;
}

export function formatBriefProse(content: string) {
    if (
        content.length <= previewCharacters ||
        /[\r\n`*_<>[\]~\\|]|^\s*(?:#|[-+]\s|\d+[.)]\s)/u.test(content)
    ) {
        return content;
    }
    const paragraphs: string[] = [];
    let paragraph = '';
    for (const { segment } of sentenceBoundary.segment(content)) {
        if (
            paragraph &&
            paragraph.length + segment.length > previewCharacters &&
            /^\p{L}/u.test(segment)
        ) {
            paragraphs.push(paragraph.trimEnd());
            paragraph = '';
        }
        paragraph += segment;
    }
    return [...paragraphs, paragraph].join('\n\n');
}

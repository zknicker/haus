import { type WidgetArtifactProps, widgetArtifactPropsSchema } from '@haus/api/widgets/artifact';

type ArtifactMessageSegment =
    | { key: string; kind: 'page'; props: WidgetArtifactProps }
    | { end: number; key: string; kind: 'text'; start: number; text: string };

export function splitArtifactFences(content: string) {
    const fence = /```page[^\S\r\n]*\r?\n([\s\S]*?)\r?\n?[ \t]*```/gu;
    const segments: ArtifactMessageSegment[] = [];
    let cursor = 0;

    for (const match of content.matchAll(fence)) {
        const matchIndex = match.index;
        const parsed = parseArtifactProps(match[1] ?? '');
        if (!(parsed && matchIndex !== undefined)) {
            continue;
        }
        if (matchIndex > cursor) {
            segments.push({
                key: `text:${cursor}:${matchIndex}`,
                kind: 'text',
                end: matchIndex,
                start: cursor,
                text: content.slice(cursor, matchIndex),
            });
        }
        segments.push({
            key: `page:${matchIndex}:${match[0].length}`,
            kind: 'page',
            props: parsed,
        });
        cursor = matchIndex + match[0].length;
    }

    if (cursor < content.length || segments.length === 0) {
        segments.push({
            key: `text:${cursor}:${content.length}`,
            kind: 'text',
            end: content.length,
            start: cursor,
            text: content.slice(cursor),
        });
    }
    return segments;
}

export function pageCardTitle(props: WidgetArtifactProps) {
    return props.title ?? pageFileName(props);
}

export function pageFileName(props: WidgetArtifactProps) {
    return props.path.split('/').filter(Boolean).at(-1) ?? props.path;
}

function parseArtifactProps(source: string) {
    try {
        return widgetArtifactPropsSchema.parse(JSON.parse(source));
    } catch {
        return null;
    }
}

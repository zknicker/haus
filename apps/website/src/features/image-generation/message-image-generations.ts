import {
    type ChatMessage,
    type HausRichReference,
    type ImageGeneration,
    parseHausRichReferences,
    parseImageGenerationReferenceTarget,
} from '@haus/api';

export type MessageImageSegment =
    | { key: string; kind: 'text'; text: string }
    | { generations: readonly ImageGeneration[]; key: string; kind: 'images' };

const noGenerations: readonly ImageGeneration[] = [];

export function messageImageGenerations(message: Pick<ChatMessage, 'imageGenerations'>) {
    return message.imageGenerations ?? noGenerations;
}

export function splitImageGenerationContent(
    content: string,
    generations: readonly ImageGeneration[]
) {
    if (generations.length === 0) {
        return [{ key: 'text:0', kind: 'text', text: content }] satisfies MessageImageSegment[];
    }
    const byId = new Map(generations.map((generation) => [generation.id, generation]));
    const placed = new Set<string>();
    const segments: MessageImageSegment[] = [];
    let text: string[] = [];
    let textKey = 0;
    let afterParagraph: ImageGeneration[] = [];

    const addText = (line: string, offset: number) => {
        if (text.length === 0) {
            textKey = offset;
        }
        text.push(line);
    };
    const flushText = () => {
        const joined = text.join('\n').replace(/^\s*\n|\n\s*$/gu, '');
        if (joined.trim().length > 0) {
            segments.push({ key: `text:${textKey}`, kind: 'text', text: joined });
        }
        text = [];
    };
    const addImages = (linked: readonly ImageGeneration[]) => {
        const fresh = linked.filter((generation) => !placed.has(generation.id));
        if (fresh.length === 0) {
            return;
        }
        for (const generation of fresh) {
            placed.add(generation.id);
        }
        flushText();
        const last = segments.at(-1);
        if (last?.kind === 'images') {
            segments[segments.length - 1] = {
                ...last,
                generations: [...last.generations, ...fresh],
            };
        } else {
            segments.push({ generations: fresh, key: `images:${fresh[0]?.id}`, kind: 'images' });
        }
    };
    const endParagraph = () => {
        addImages(afterParagraph);
        afterParagraph = [];
    };

    for (const line of contentLines(content)) {
        const blank = line.text.trim().length === 0;
        if (line.fenced || blank) {
            if (blank && !line.fenced) {
                endParagraph();
            }
            addText(line.text, line.offset);
            continue;
        }
        const linked = lineImageLinks(line.text, byId);
        if (linked.kind === 'text') {
            addText(line.text, line.offset);
        } else if (linked.kind === 'inline') {
            addText(line.text, line.offset);
            afterParagraph.push(...linked.generations);
        } else {
            if (linked.lead.length > 0) {
                addText(linked.lead, line.offset);
            }
            addImages(linked.generations);
        }
    }
    endParagraph();
    flushText();

    addImages(generations);
    return (
        segments.length > 0 ? segments : [{ key: 'text:0', kind: 'text', text: content }]
    ) satisfies MessageImageSegment[];
}

type LineImageLinks =
    | { kind: 'text' }
    | { generations: ImageGeneration[]; kind: 'inline' }
    | { generations: ImageGeneration[]; kind: 'trailing'; lead: string };

function lineImageLinks(line: string, byId: ReadonlyMap<string, ImageGeneration>) {
    const backed = parseHausRichReferences(line).flatMap((reference) => {
        const generation = recordedGeneration(reference, byId);
        return generation ? [{ generation, reference }] : [];
    });
    if (backed.length === 0) {
        return { kind: 'text' } satisfies LineImageLinks;
    }
    let runStart = line.trimEnd().length;
    let index = backed.length - 1;
    while (index >= 0) {
        const entry = backed[index];
        if (!entry || line.slice(entry.reference.end, runStart).trim().length > 0) {
            break;
        }
        runStart = entry.reference.start;
        index -= 1;
    }
    const trailing = backed.slice(index + 1);
    if (trailing.length === 0) {
        return {
            generations: backed.map((entry) => entry.generation),
            kind: 'inline',
        } satisfies LineImageLinks;
    }
    const lead = line.slice(0, runStart).trimEnd();
    if (index >= 0) {
        return {
            generations: backed.map((entry) => entry.generation),
            kind: 'trailing',
            lead,
        } satisfies LineImageLinks;
    }
    return {
        generations: trailing.map((entry) => entry.generation),
        kind: 'trailing',
        lead: bareMarker.test(lead) ? '' : lead,
    } satisfies LineImageLinks;
}

const bareMarker = /^\s*(?:[-*+>]|\d+[.)])?\s*$/u;

function recordedGeneration(
    reference: HausRichReference,
    byId: ReadonlyMap<string, ImageGeneration>
) {
    if (reference.kind !== 'image-generation') {
        return null;
    }
    const id = parseImageGenerationReferenceTarget(reference.id);
    return (id ? byId.get(id) : undefined) ?? null;
}

interface ContentLine {
    fenced: boolean;
    offset: number;
    text: string;
}

function contentLines(content: string) {
    const lines: ContentLine[] = [];
    let fence: string | null = null;
    let offset = 0;
    for (const text of content.split('\n')) {
        const marker = /^[ \t]*(`{3,}|~{3,})/u.exec(text)?.[1];
        let fenced = fence !== null;
        if (fence === null && marker) {
            fence = marker;
            fenced = true;
        } else if (fence !== null && marker?.startsWith(fence)) {
            fence = null;
        }
        lines.push({ fenced, offset, text });
        offset += text.length + 1;
    }
    return lines;
}

import { splitVisualFences, visualFallbackText } from '@haus/api/widgets/visual';

export function messagePreviewLine(content: string) {
    return visualsAsFallbackText(content)
        .replace(markdownLinkPattern, (_match, label: string) => label)
        .replace(blockMarkerPattern, '')
        .replace(emphasisMarkerPattern, '')
        .replace(escapePattern, '$1')
        .replace(/\s+/gu, ' ')
        .trim();
}

function visualsAsFallbackText(content: string) {
    return splitVisualFences(content)
        .map((segment) => (segment.kind === 'visual' ? visualFallbackText(segment) : segment.text))
        .join('');
}

const markdownLinkPattern = /(?<!\\)\[([^\]\n]+)\]\((?:[^)\n]+)\)/gu;

const blockMarkerPattern = /^[\t ]*(?:#{1,6}|[*+-])[\t ]+/gmu;

const emphasisMarkerPattern = /(?<!\\)(?:\*\*|__|`)/gu;

const escapePattern = /\\([!-/:-@[-`{-~])/gu;

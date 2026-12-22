import { splitVisualFences, visualFallbackText } from '@haus/api/widgets/visual';
import { pageCardTitle, splitArtifactFences } from './artifact-fences.ts';

export function messagePreviewLine(content: string) {
    return visualsAsFallbackText(pagesAsTitles(content))
        .replace(markdownLinkPattern, (_match, label: string) => label)
        .replace(blockMarkerPattern, '')
        .replace(emphasisMarkerPattern, '')
        .replace(escapePattern, '$1')
        .replace(/\s+/gu, ' ')
        .trim();
}

function pagesAsTitles(content: string) {
    return splitArtifactFences(content)
        .map((segment) => (segment.kind === 'page' ? pageCardTitle(segment.props) : segment.text))
        .join('');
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

import type { FileTextRenderer } from '../chats/file-text-preview.tsx';
import { artifactFileKind } from './icons/artifact-file-kind.ts';

interface ArtifactFile {
    content_type: string;
    filename: string;
}

export function artifactTextRenderer(artifact: ArtifactFile) {
    switch (artifactFileKind(artifact)) {
        case 'html':
            return 'html' satisfies FileTextRenderer | null;
        case 'code':
        case 'text':
            return 'code' satisfies FileTextRenderer | null;
        case 'document':
            return (
                matches(artifact, ['text/markdown'], ['md', 'mdx', 'markdown']) ? 'markdown' : null
            ) satisfies FileTextRenderer | null;
        case 'spreadsheet':
            return (
                matches(artifact, ['text/csv', 'text/tab-separated-values'], ['csv', 'tsv'])
                    ? 'code'
                    : null
            ) satisfies FileTextRenderer | null;
        default:
            return null;
    }
}

function matches(artifact: ArtifactFile, types: string[], extensions: string[]) {
    const type = artifact.content_type.split(';')[0]?.trim().toLowerCase() ?? '';
    const extension = artifact.filename.split('.').pop()?.toLowerCase() ?? '';
    return types.includes(type) || extensions.includes(extension);
}

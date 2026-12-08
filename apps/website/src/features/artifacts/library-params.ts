import {
    type ArtifactCreator,
    type ArtifactListInput,
    artifactListInputSchema,
    parseArtifactPath,
} from '@haus/api';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { serverRoute } from '../servers/server-routes.ts';
import { creatorKey, parseCreatorKey } from './artifact-creators.ts';

export type ArtifactKindFilter = ArtifactListInput['kind'];

export const artifactKindFilters: readonly ArtifactKindFilter[] =
    artifactListInputSchema.shape.kind.unwrap().options;

export interface ArtifactLibraryView {
    creator: ArtifactCreator | null;
    folder: string;
    kind: ArtifactKindFilter;
}

export function parseLibrarySearch(params: URLSearchParams): ArtifactLibraryView {
    const folder = parseArtifactPath(params.get('folder') ?? '');
    return {
        creator: parseCreatorKey(params.get('creator')),
        folder: folder.ok ? folder.path : '',
        kind: artifactKindFilters.find((kind) => kind === params.get('kind')) ?? 'all',
    };
}

export function librarySearch(view: ArtifactLibraryView): string {
    const params = new URLSearchParams();
    if (view.folder) {
        params.set('folder', view.folder);
    }
    if (view.kind !== 'all') {
        params.set('kind', view.kind);
    }
    if (view.creator) {
        params.set('creator', creatorKey(view.creator));
    }
    const search = params.toString();
    return search ? `?${search}` : '';
}

export function libraryHref(slug: string, view: ArtifactLibraryView): string {
    return `${serverRoute(slug)}/artifacts${librarySearch(view)}`;
}

export interface ArtifactViewerContext extends ArtifactLibraryView {
    query: string;
}

export function viewerContextParams(context: ArtifactViewerContext): URLSearchParams {
    const params = new URLSearchParams(librarySearch(context));
    params.delete('folder');
    params.set('in', context.folder);
    if (context.query.trim()) {
        params.set('q', context.query.trim());
    }
    return params;
}

export function parseViewerContext(params: URLSearchParams): ArtifactViewerContext | null {
    const folder = params.get('in');
    if (folder === null) {
        return null;
    }
    const view = parseLibrarySearch(new URLSearchParams({ ...Object.fromEntries(params), folder }));
    return { ...view, query: params.get('q') ?? '' };
}

export function artifactViewerHref(
    slug: string,
    artifactId: string,
    context: ArtifactViewerContext | null
): string {
    const path = `${serverRoute(slug)}/artifacts/${encodeURIComponent(artifactId)}`;
    return context ? `${path}?${viewerContextParams(context).toString()}` : path;
}

export function useArtifactLibraryParams() {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const view = parseLibrarySearch(params);
    const go = (next: ArtifactLibraryView, replace: boolean) =>
        navigate({ search: librarySearch(next) }, { replace });

    return {
        ...view,
        clearFilters: () => go({ ...view, creator: null, kind: 'all' }, true),
        openFolder: (folder: string) => go({ ...view, folder }, false),
        selectCreator: (creator: ArtifactCreator | null) => go({ ...view, creator }, true),
        selectKind: (kind: ArtifactKindFilter) => go({ ...view, kind }, true),
    };
}

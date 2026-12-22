import { isTaskShortId } from '@haus/api';
import { parseArtifactPageKey } from '../../routes/app/desktop-page-paths.ts';
import { resolveActiveSection } from '../../routes/app/server-route-state.ts';
import type { TabPage } from './tab-identity.ts';

export function parseTabPath(path: string) {
    const [pathname = '', search = ''] = path.split('?');
    const segments = pathname.split('/').map(decodeSegment);
    const slug = segments[2] ?? '';
    const [section = '', first = '', second = '', third = ''] = segments.slice(3);
    if (section === '' && segments.length <= 4) {
        return { kind: 'home' } satisfies TabPage;
    }
    if (section === 'inbox') {
        return { kind: 'inbox' } satisfies TabPage;
    }
    if (section === 'pulls' && third) {
        return {
            kind: 'pullRequest',
            name: `${second}#${third}`,
            repository: `${first}/${second}`,
        } satisfies TabPage;
    }
    const idPage = first && Object.hasOwn(idPages, section) ? idPages[section as IdSection] : null;
    if (idPage && first) {
        return idPage(first);
    }
    return parseSectionPage({ first, pathname, search, second, section, slug });
}

function parseSectionPage({
    first,
    pathname,
    search,
    second,
    section,
    slug,
}: {
    first: string;
    pathname: string;
    search: string;
    second: string;
    section: string;
    slug: string;
}) {
    switch (section) {
        case 'artifacts':
            return (
                first
                    ? artifactPage(first, new URLSearchParams(search))
                    : sectionPage(pathname, slug)
            ) satisfies TabPage;
        case 'issues':
            return (
                first && !second ? { code: first, kind: 'issue' } : sectionPage(pathname, slug)
            ) satisfies TabPage;
        case 'tasks':
            return tasksPage(first, second) ?? sectionPage(pathname, slug);
        case 'settings':
            return { kind: 'settings', page: first } satisfies TabPage;
        default:
            return sectionPage(pathname, slug);
    }
}

const idPages = {
    agents: (agentId: string) => ({ agentId, kind: 'agent' }),
    chats: (chatId: string) => ({ chatId, kind: 'chat' }),
    captain: (agentId: string) => ({ agentId, kind: 'captain' }),
    files: (chatId: string) => ({ chatId, kind: 'files' }),
} as const satisfies Record<string, (id: string) => TabPage>;

type IdSection = keyof typeof idPages;

function artifactPage(key: string, search: URLSearchParams) {
    return {
        kind: 'artifact',
        shared: parseArtifactPageKey(key)
            ? null
            : { artifactId: key, revisionId: search.get('revision') },
        title: search.get('title'),
    } satisfies TabPage;
}

function tasksPage(shortId: string, rest: string) {
    return (
        shortId && !rest && isTaskShortId(shortId) ? { kind: 'task', shortId } : null
    ) satisfies TabPage | null;
}

function sectionPage(pathname: string, slug: string) {
    return { kind: 'section', section: resolveActiveSection(pathname, slug) } satisfies TabPage;
}

function decodeSegment(segment: string) {
    try {
        return decodeURIComponent(segment);
    } catch {
        return segment;
    }
}

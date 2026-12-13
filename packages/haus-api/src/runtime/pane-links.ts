import { type ChatPaneTarget, chatPaneTargetKey } from './contracts.ts';

export function isWorkspaceChatPaneTarget(
    target: ChatPaneTarget
): target is Extract<ChatPaneTarget, { kind: `workspace${string}` }> {
    return (
        target.kind === 'workspaceFile' ||
        target.kind === 'workspaceDirectory' ||
        target.kind === 'workspaceRoot'
    );
}

export function mergeChatPaneOpenTarget(targets: ChatPaneTarget[], target: ChatPaneTarget) {
    const key = chatPaneTargetKey(target);
    if (targets.some((candidate) => chatPaneTargetKey(candidate) === key)) {
        return { activeKey: key, targets } satisfies {
            activeKey: string;
            targets: ChatPaneTarget[];
        };
    }

    if (isWorkspaceChatPaneTarget(target)) {
        const workspaceIndex = targets.findIndex(isWorkspaceChatPaneTarget);
        const workspaceTarget = targets[workspaceIndex];
        if (workspaceTarget) {
            if (target.kind !== 'workspaceFile') {
                return { activeKey: chatPaneTargetKey(workspaceTarget), targets } satisfies {
                    activeKey: string;
                    targets: ChatPaneTarget[];
                };
            }
            return {
                activeKey: key,
                targets: targets.map((candidate, index) =>
                    index === workspaceIndex ? target : candidate
                ),
            } satisfies { activeKey: string; targets: ChatPaneTarget[] };
        }
    }

    return { activeKey: key, targets: [...targets, target] } satisfies {
        activeKey: string;
        targets: ChatPaneTarget[];
    };
}

export function parseChatPaneTargetLink(href: string) {
    let url: URL;

    if (/[\\/]\.{1,2}(?:[\\/]|$)/u.test(href)) {
        return null;
    }

    try {
        url = new URL(href);
    } catch {
        return null;
    }

    if (url.protocol !== 'haus:' || url.search || url.hash) {
        return null;
    }

    const path = parseTargetPath(url.pathname);
    if (path === null) {
        return null;
    }

    switch (url.hostname) {
        case 'workspace':
            return (
                path ? { kind: 'workspaceFile', path } : { kind: 'workspaceDirectory', path: '' }
            ) satisfies ChatPaneTarget | null;
        default:
            return null;
    }
}

export function formatChatPaneTargetLink(target: ChatPaneTarget) {
    const host = 'workspace';
    const path = target.path
        .split('/')
        .filter(Boolean)
        .map((segment) => encodeURIComponent(segment))
        .join('/');

    return `haus://${host}/${path}`;
}

function parseTargetPath(pathname: string) {
    if (!pathname.startsWith('/') || pathname.startsWith('//')) {
        return null;
    }

    let path: string;

    try {
        path = decodeURIComponent(pathname.slice(1));
    } catch {
        return null;
    }

    if (
        path.startsWith('/') ||
        path.startsWith('\\') ||
        (path.length > 0 &&
            path.split('/').some((segment) => segment === '..' || segment.length === 0))
    ) {
        return null;
    }

    return path;
}

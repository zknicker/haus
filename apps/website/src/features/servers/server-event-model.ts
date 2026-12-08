export interface ServerEventTarget {
    id: string;
    slug: string;
}

export function serverEventTargets(
    servers: readonly ServerEventTarget[],
    openServer: ServerEventTarget | null | undefined
): ServerEventTarget[] {
    const targets = new Map<string, ServerEventTarget>();

    for (const server of [...servers, ...(openServer ? [openServer] : [])]) {
        targets.set(server.id, { id: server.id, slug: server.slug });
    }

    return [...targets.values()];
}

export function serverSlugFromPath(pathname: string): string | null {
    const [, root, slug] = pathname.split('/');
    return root === 's' && slug ? slug : null;
}

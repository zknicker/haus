export function getCurrentChatId(pathname: string, serverSlug: string) {
    const prefix = `/s/${serverSlug}/chats/`;
    return pathname.startsWith(prefix)
        ? decodeURIComponent(pathname.slice(prefix.length).split('/')[0] ?? '')
        : null;
}

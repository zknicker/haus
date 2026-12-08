export function resolveChatComposerPlaceholder(override?: string) {
    return override ?? 'Message';
}

export function hasChatComposerPayload({
    attachmentCount,
    content,
}: {
    attachmentCount: number;
    content: string;
}) {
    return content.trim().length > 0 || attachmentCount > 0;
}

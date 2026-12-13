const channelHandlePattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/u;

export function isValidChannelHandle(value: string) {
    return channelHandlePattern.test(value);
}

export function channelHandleIssue(value: string) {
    const trimmed = value.trim();

    return trimmed.length > 0 && !isValidChannelHandle(trimmed)
        ? 'Project names are single handles: letters, numbers, dashes, or underscores — no spaces, up to 32 characters.'
        : null;
}

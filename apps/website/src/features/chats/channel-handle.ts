const handlePattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/u;

export function isValidChannelHandle(value: string) {
    return handlePattern.test(value);
}

export function dashSpaces(value: string) {
    return value.trimStart().replace(/\s+/gu, '-');
}

export function projectNameIssue(value: string) {
    return handleIssue('Project', value);
}

export function channelNameIssue(value: string) {
    return handleIssue('Channel', value);
}

function handleIssue(noun: 'Channel' | 'Project', value: string) {
    const trimmed = value.trim();

    return trimmed.length > 0 && !isValidChannelHandle(trimmed)
        ? `${noun} names are single handles: letters, numbers, dashes, or underscores — no spaces, up to 32 characters.`
        : null;
}

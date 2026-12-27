export function handleList(handles: readonly string[]) {
    return handles.length > 0 ? handles.map((handle) => `@${handle}`).join(', ') : 'none';
}

export function timezoneSuffix(timezone: string | null | undefined) {
    return ` [timezone: ${timezone ?? 'unknown'}]`;
}

export function descriptionSuffix(description: string | null) {
    return description ? ` — ${description}` : '';
}

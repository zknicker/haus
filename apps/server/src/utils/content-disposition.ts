export function attachmentDisposition(filename: string) {
    return contentDisposition('attachment', filename);
}

export function contentDisposition(type: 'inline' | 'attachment', filename: string) {
    const fallback = filename
        .normalize('NFKD')
        .replace(/[^\x20-\x7e]/gu, '_')
        .replace(/["\\]/gu, '_');
    return `${type}; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

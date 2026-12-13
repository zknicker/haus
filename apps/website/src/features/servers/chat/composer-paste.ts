export function pastedFiles(clipboard: Pick<DataTransfer, 'files' | 'getData' | 'types'> | null) {
    if (!clipboard || clipboard.files.length === 0) {
        return [];
    }
    const types = Array.from(clipboard.types);
    const isRichText =
        types.includes('text/html') &&
        types.includes('text/plain') &&
        clipboard.getData('text/plain').trim().length > 0;
    return isRichText ? [] : Array.from(clipboard.files);
}

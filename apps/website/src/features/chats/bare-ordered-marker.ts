export function escapeBareOrderedMarkers(content: string): string {
    const lines = content.split('\n');
    let fence: null | string = null;

    return lines
        .map((line, index) => {
            const opensFence = fenceMarker(line);

            if (opensFence) {
                fence = fence === opensFence ? null : (fence ?? opensFence);
                return line;
            }

            const previous = index === 0 ? '' : (lines[index - 1] ?? '');

            if (fence || previous.trim().length > 0) {
                return line;
            }

            return line.replace(bareOrderedMarkerPattern, '$1\\$2');
        })
        .join('\n');
}

const bareOrderedMarkerPattern = /^( {0,3}\d{1,9})([.)])[ \t]*\r?$/u;

function fenceMarker(line: string) {
    return /^[ \t]{0,3}(`{3,}|~{3,})/u.exec(line)?.[1]?.[0] ?? null;
}

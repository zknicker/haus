export const unnamedViewGraceMs = 500;

export function createViewSweeper(graceMs = unnamedViewGraceMs) {
    const unnamedSince = new Map<string, number>();
    return {
        sweep(viewIds: readonly string[], named: ReadonlySet<string>, now: number): string[] {
            const present = new Set(viewIds);
            for (const id of unnamedSince.keys()) {
                if (named.has(id) || !present.has(id)) {
                    unnamedSince.delete(id);
                }
            }
            const closing: string[] = [];
            for (const id of viewIds) {
                if (named.has(id)) {
                    continue;
                }
                const since = unnamedSince.get(id);
                if (since === undefined) {
                    unnamedSince.set(id, now);
                } else if (now - since >= graceMs) {
                    unnamedSince.delete(id);
                    closing.push(id);
                }
            }
            return closing;
        },
    };
}

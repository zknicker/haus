const holds = new Map<string, number>();

export function holdWorktree(path: string) {
    holds.set(path, (holds.get(path) ?? 0) + 1);
    let released = false;
    return () => {
        if (released) {
            return;
        }
        released = true;
        const left = (holds.get(path) ?? 1) - 1;
        if (left === 0) {
            holds.delete(path);
        } else {
            holds.set(path, left);
        }
    };
}

export function isWorktreeHeld(path: string) {
    return holds.has(path);
}

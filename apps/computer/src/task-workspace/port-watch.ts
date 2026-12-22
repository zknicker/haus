const firstLookMs = 300;
const slowestLookMs = 5000;
const slowdown = 1.4;
const giveUpMs = 180_000;
const hintLookMs = 250;
const betweenHintsMs = 1000;
const portHint =
    /https?:\/\/|localhost|127\.0\.0\.1|0\.0\.0\.0|\blisten|\bready\b|\bport\b|\bstarted\b/iu;

export function createPortWatch(look: () => Promise<'found' | 'waiting'>) {
    const startedAt = Date.now();
    let delay = firstLookMs;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let dueAt = Number.POSITIVE_INFINITY;
    let finds = 0;
    let lookedAt = 0;
    let stopped = false;
    let looking: Promise<void> | null = null;

    const settled = () => finds >= 2 || Date.now() - startedAt > giveUpMs;

    const schedule = (ms: number) => {
        const at = Date.now() + ms;
        if (stopped || at >= dueAt) {
            return;
        }
        if (timer !== null) {
            clearTimeout(timer);
        }
        dueAt = at;
        timer = setTimeout(() => {
            timer = null;
            dueAt = Number.POSITIVE_INFINITY;
            void lookNow();
        }, ms);
        timer.unref();
    };

    const lookNow = () => {
        looking ??= look()
            .then(
                (result) => {
                    finds = result === 'found' ? finds + 1 : 0;
                },
                (cause: unknown) => {
                    console.error(
                        `A workspace run's ports were not read: ${cause instanceof Error ? cause.message : cause}`
                    );
                }
            )
            .finally(() => {
                looking = null;
                lookedAt = Date.now();
                if (!settled()) {
                    schedule(delay);
                    delay = Math.min(delay * slowdown, slowestLookMs);
                }
            });
        return looking;
    };

    schedule(firstLookMs);
    return {
        hear: (text: string) => {
            if (finds < 2 && portHint.test(text)) {
                const soonest = lookedAt + betweenHintsMs - Date.now();
                schedule(settled() ? slowestLookMs : Math.max(hintLookMs, soonest));
            }
        },
        lookNow,
        stop: () => {
            stopped = true;
            if (timer !== null) {
                clearTimeout(timer);
            }
        },
    };
}
export type PortWatch = ReturnType<typeof createPortWatch>;

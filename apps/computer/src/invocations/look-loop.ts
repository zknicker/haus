const lookEveryMs = 3000;
const watchMs = 30_000;

export function createLookLoop(input: {
    everyMs?: number;
    isBusy: () => boolean;
    lookouts: ReadonlyArray<{ look: () => Promise<void>; what: string }>;
}) {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let watchUntil = 0;

    async function lookAtEverything() {
        await Promise.all(
            input.lookouts.map(({ look, what }) =>
                look().catch((cause: unknown) => {
                    console.error(
                        `Could not look for ${what}: ${cause instanceof Error ? cause.message : cause}`
                    );
                })
            )
        );
        timer = null;
        if (input.isBusy() || Date.now() < watchUntil) {
            lookSoon();
        }
    }

    function lookSoon() {
        timer ??= setTimeout(() => void lookAtEverything(), input.everyMs ?? lookEveryMs);
        timer.unref();
    }

    return {
        watch: () => {
            watchUntil = Date.now() + watchMs;
            lookSoon();
        },
    };
}

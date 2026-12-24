export async function settledWithin(work: Promise<unknown>, ms: number) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, ms);
    });
    try {
        await Promise.race([work, limit]);
    } finally {
        clearTimeout(timer);
    }
}

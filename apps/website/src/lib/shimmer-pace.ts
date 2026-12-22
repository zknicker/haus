const frameMs = 33;
const restMs = 4000;

export function installShimmerPace(target: Document) {
    target.addEventListener('animationstart', (event) => {
        if (event.animationName !== 'text-shimmer' || !(event.target instanceof Element)) {
            return;
        }
        for (const sweep of event.target.getAnimations({ subtree: true })) {
            sweep.pause();
            draw(event.target, sweep, 0);
        }
    });
}

function draw(highlight: Element, sweep: Animation, elapsed: number) {
    if (sweep.playState !== 'paused') {
        return;
    }
    const sweepMs = Number(sweep.effect?.getComputedTiming().duration);
    const resting = elapsed >= sweepMs || !highlight.ownerDocument.hasFocus();
    highlight.toggleAttribute('data-resting', resting);
    sweep.currentTime = resting ? 0 : elapsed;
    setTimeout(
        () => draw(highlight, sweep, resting ? 0 : elapsed + frameMs),
        resting ? restMs : frameMs
    );
}

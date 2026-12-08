const MOTION_TARGET_SELECTOR =
    '.chat-composer-editor > div, [data-slot="prompt-input-action"], [data-slot="prompt-input-send"]';
const FALLBACK_DURATION_MS = 300;
const FALLBACK_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

export interface ComposerLayoutOrigin {
    shellHeight: number;
    targets: Map<HTMLElement, Point>;
}

interface Point {
    x: number;
    y: number;
}

const runningMotions = new WeakMap<HTMLElement, Animation[]>();

export function captureComposerLayout(shell: HTMLElement, { isExpanded }: { isExpanded: boolean }) {
    const targets = new Map<HTMLElement, Point>();

    for (const target of motionTargets(shell)) {
        const rect = target.getBoundingClientRect();
        const lineHeight = editorLineHeight(target);
        targets.set(target, {
            x: rect.left,
            y:
                isExpanded || lineHeight === null
                    ? rect.top
                    : composerCompactLineTop({ height: rect.height, lineHeight, top: rect.top }),
        });
    }

    return { shellHeight: shell.getBoundingClientRect().height, targets };
}

export function playComposerLayoutMotion(shell: HTMLElement, origin: ComposerLayoutOrigin) {
    cancelComposerLayoutMotion(shell);

    if (prefersReducedMotion()) {
        return;
    }

    const destinationHeight = shell.getBoundingClientRect().height;
    const style = getComputedStyle(shell);
    const options = {
        duration:
            Number.parseFloat(style.getPropertyValue('--composer-layout-duration')) ||
            FALLBACK_DURATION_MS,
        easing: style.getPropertyValue('--composer-layout-ease').trim() || FALLBACK_EASING,
    };
    const motions = [
        shell.animate(
            [
                { height: `${origin.shellHeight}px`, minHeight: '0px' },
                { height: `${destinationHeight}px`, minHeight: '0px' },
            ],
            options
        ),
    ];

    for (const target of motionTargets(shell)) {
        const from = origin.targets.get(target);
        if (!from) {
            continue;
        }
        const rect = target.getBoundingClientRect();
        const delta = composerLayoutDelta({ from, to: { x: rect.left, y: rect.top } });
        if (delta.x !== 0 || delta.y !== 0) {
            motions.push(
                target.animate(
                    [{ translate: `${delta.x}px ${delta.y}px` }, { translate: '0px 0px' }],
                    options
                )
            );
        }
    }

    runningMotions.set(shell, motions);
}

export function cancelComposerLayoutMotion(shell: HTMLElement) {
    for (const motion of runningMotions.get(shell) ?? []) {
        motion.cancel();
    }
    runningMotions.delete(shell);
}

export function composerLayoutDelta({ from, to }: { from: Point; to: Point }) {
    return { x: from.x - to.x, y: from.y - to.y };
}

export function composerCompactLineTop({
    height,
    lineHeight,
    top,
}: {
    height: number;
    lineHeight: number;
    top: number;
}) {
    return top + Math.max(0, height - lineHeight) / 2;
}

function motionTargets(shell: HTMLElement) {
    return Array.from(shell.querySelectorAll<HTMLElement>(MOTION_TARGET_SELECTOR));
}

function editorLineHeight(target: HTMLElement) {
    const editor = target.querySelector<HTMLElement>('[role="textbox"]');
    if (!editor) {
        return null;
    }
    const lineHeight = Number.parseFloat(getComputedStyle(editor).lineHeight);
    return Number.isFinite(lineHeight) ? lineHeight : null;
}

function prefersReducedMotion() {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

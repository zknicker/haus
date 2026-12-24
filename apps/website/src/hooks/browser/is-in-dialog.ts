export function isInDialog(target: EventTarget | null) {
    return (
        target instanceof Element &&
        target.closest('[role="dialog"], [role="alertdialog"], [aria-modal="true"]') !== null
    );
}

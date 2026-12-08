export function revealTab(tab: HTMLElement) {
    const list = tab.offsetParent;
    if (!(list instanceof HTMLElement)) {
        return;
    }
    const next = revealScrollLeft(
        { clientWidth: list.clientWidth, scrollLeft: list.scrollLeft },
        { left: tab.offsetLeft, width: tab.offsetWidth }
    );
    if (next !== null) {
        list.scrollLeft = next;
    }
}

export function revealScrollLeft(
    port: { clientWidth: number; scrollLeft: number },
    tab: { left: number; width: number }
): number | null {
    const right = tab.left + tab.width;
    const target =
        tab.left < port.scrollLeft || tab.width > port.clientWidth
            ? tab.left
            : right > port.scrollLeft + port.clientWidth
              ? right - port.clientWidth
              : port.scrollLeft;
    return target === port.scrollLeft ? null : target;
}

export interface StripBox {
    readonly height: number;
    readonly left: number;
    readonly top: number;
    readonly width: number;
}

export interface StripRects {
    readonly header: { readonly left: number; readonly top: number };
    readonly rowTop: number;
    readonly scroller: {
        readonly clientLeft: number;
        readonly clientTop: number;
        readonly clientWidth: number;
        readonly left: number;
        readonly scrollTop: number;
        readonly top: number;
    };
}

export function stripBox({ header, rowTop, scroller }: StripRects): StripBox {
    const contentTop = scroller.top + scroller.clientTop - scroller.scrollTop;
    const contentLeft = scroller.left + scroller.clientLeft;
    return {
        height: Math.max(0, rowTop - contentTop),
        left: contentLeft - header.left,
        top: contentTop - header.top,
        width: Math.max(0, scroller.clientWidth - 1),
    };
}

export function readStripRects(header: HTMLElement): StripRects | null {
    const row = header.parentElement;
    const scroller = row ? scrollParent(row) : null;
    if (!(row && scroller)) {
        return null;
    }
    const headerRect = header.getBoundingClientRect();
    const scrollerRect = scroller.getBoundingClientRect();
    return {
        header: { left: headerRect.left, top: headerRect.top },
        rowTop: row.getBoundingClientRect().top,
        scroller: {
            clientLeft: scroller.clientLeft,
            clientTop: scroller.clientTop,
            clientWidth: scroller.clientWidth,
            left: scrollerRect.left,
            scrollTop: scroller.scrollTop,
            top: scrollerRect.top,
        },
    };
}

export function scrollParent(element: HTMLElement): HTMLElement | null {
    for (let node = element.parentElement; node; node = node.parentElement) {
        const { overflowY } = getComputedStyle(node);
        if (overflowY === 'auto' || overflowY === 'scroll') {
            return node;
        }
    }
    return null;
}

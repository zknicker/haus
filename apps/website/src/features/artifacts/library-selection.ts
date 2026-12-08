import type { PressEvent, Selection } from 'react-aria-components';

export interface LibrarySelection {
    clear: () => void;
    keys: Selection;
    onChange: (keys: Selection) => void;
}

export function librarySelectionProps(selection: LibrarySelection) {
    return {
        escapeKeyBehavior: 'clearSelection' as const,
        onSelectionChange: selection.onChange,
        selectedKeys: selection.keys,
        selectionBehavior: 'replace' as const,
        selectionMode: 'multiple' as const,
    };
}

export function useLibraryItemPress() {
    return (onOpen: () => void) => (event: PressEvent) => {
        const modified = event.metaKey || event.ctrlKey || event.shiftKey;
        if (modified || (event.pointerType !== 'mouse' && event.pointerType !== 'pen')) {
            return;
        }
        const box = event.target.getBoundingClientRect();
        const press = { at: performance.now(), x: box.left + event.x, y: box.top + event.y };
        const echo = isDoubleClickEcho(lastOpen, press);
        lastOpen = press;
        if (!echo) {
            onOpen();
        }
    };
}

export interface LibraryPressPoint {
    at: number;
    x: number;
    y: number;
}

export function isDoubleClickEcho(previous: LibraryPressPoint | null, press: LibraryPressPoint) {
    return (
        previous !== null &&
        press.at - previous.at < doubleClickMs &&
        Math.hypot(press.x - previous.x, press.y - previous.y) <= doubleClickSlop
    );
}

const doubleClickMs = 500;
const doubleClickSlop = 4;
let lastOpen: LibraryPressPoint | null = null;

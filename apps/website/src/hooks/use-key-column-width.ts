import * as React from 'react';

const keyColumnSelector = '.task-list__key';

export function useKeyColumnWidth<T extends HTMLElement>() {
    const ref = React.useRef<T>(null);
    React.useLayoutEffect(() => {
        const list = ref.current;
        if (!list) {
            return;
        }
        let live = true;
        const measure = () => {
            if (live) {
                list.style.setProperty('--task-list-key-width', `${widestKey(list)}px`);
            }
        };
        measure();
        const observer = new MutationObserver(measure);
        observer.observe(list, { characterData: true, childList: true, subtree: true });
        void document.fonts.ready.then(measure);
        return () => {
            live = false;
            observer.disconnect();
        };
    }, []);
    return ref;
}

export function widestKey(list: HTMLElement) {
    const range = document.createRange();
    const widths = [...list.querySelectorAll(keyColumnSelector)].map((key) => {
        range.selectNodeContents(key);
        return range.getBoundingClientRect().width;
    });
    return Math.ceil(Math.max(0, ...widths));
}

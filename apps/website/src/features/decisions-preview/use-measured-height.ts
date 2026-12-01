import * as React from 'react';

export function useMeasuredHeight<T extends HTMLElement>() {
    const [node, setNode] = React.useState<T | null>(null);
    const [height, setHeight] = React.useState<number | 'auto'>('auto');
    React.useEffect(() => {
        if (!node) {
            return;
        }
        const observer = new ResizeObserver(([entry]) => {
            if (entry) {
                setHeight(entry.borderBoxSize[0]?.blockSize ?? entry.contentRect.height);
            }
        });
        observer.observe(node);
        return () => observer.disconnect();
    }, [node]);
    return { height, ref: setNode };
}

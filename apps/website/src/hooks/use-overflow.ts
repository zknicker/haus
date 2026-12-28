import * as React from 'react';

export function useOverflow<T extends HTMLElement>(isExpanded: boolean) {
    const ref = React.useRef<T>(null);
    const [overflows, setOverflows] = React.useState(false);
    React.useLayoutEffect(() => {
        const element = ref.current;
        if (!element || isExpanded) {
            return;
        }
        const measure = () => setOverflows(element.scrollHeight > element.clientHeight + 1);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        if (element.firstElementChild) {
            observer.observe(element.firstElementChild);
        }
        return () => observer.disconnect();
    }, [isExpanded]);
    return { overflows, ref };
}

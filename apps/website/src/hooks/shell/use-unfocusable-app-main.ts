import * as React from 'react';

export function useUnfocusableAppMain(): void {
    React.useEffect(() => {
        const main = document.querySelector<HTMLElement>('main.app-layout__main[tabindex]');
        main?.removeAttribute('tabindex');
    });
}

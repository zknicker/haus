import * as React from 'react';

export const CaptainTaskOpenerContext = React.createContext<((shortId: string) => void) | null>(
    null
);

export function useCaptainTaskOpener() {
    return React.use(CaptainTaskOpenerContext);
}

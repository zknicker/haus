import * as React from 'react';
import { saveRefusal } from './save-refusal.ts';
import { showSaveError } from './saving-toast.ts';

export function useInlineFailure() {
    const [error, setError] = React.useState<Error>();
    const isShown = React.useRef(false);
    React.useLayoutEffect(() => {
        isShown.current = true;
        return () => {
            isShown.current = false;
        };
    }, []);
    const fail = React.useCallback((refusal: Error) => {
        const shown = saveRefusal(refusal);
        setError(shown);
        if (!isShown.current) {
            showSaveError(shown);
        }
    }, []);
    const reset = React.useCallback(() => setError(undefined), []);
    return { error, fail, reset };
}

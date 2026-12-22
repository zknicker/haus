import * as React from 'react';

export function useReadsLanded(...reads: readonly { isLoading: boolean }[]) {
    const [landed, setLanded] = React.useState(false);
    const settled = landed || reads.every((read) => !read.isLoading);
    if (settled && !landed) {
        setLanded(true);
    }
    return settled;
}

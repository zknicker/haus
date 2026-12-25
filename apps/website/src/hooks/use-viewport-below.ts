import { useMediaQuery } from './use-media-query.ts';

export function useViewportBelow(breakpoint: number) {
    return useMediaQuery(`(max-width: ${String(breakpoint - 1)}px)`);
}

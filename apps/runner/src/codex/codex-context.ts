import type { StandingContext } from '../turn/runtime-driver.ts';

const longestPart = /[^]{1,9000}/gu;

export function codexContext({ current }: StandingContext) {
    return Object.fromEntries(
        Object.entries(current).flatMap(([name, text]) =>
            (text?.match(longestPart) ?? []).map((value, index) => [
                `haus-${name}-${String(index + 1).padStart(2, '0')}`,
                { kind: 'application', value },
            ])
        )
    );
}

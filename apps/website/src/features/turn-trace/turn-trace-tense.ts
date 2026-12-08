export type TraceTense = 'past' | 'present';

export interface TraceLabel {
    readonly past: string;
    readonly present: string;
}

export function traceLabel(past: string, present: string): TraceLabel {
    return { past, present };
}

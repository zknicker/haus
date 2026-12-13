export interface RuntimeSessionFailure {
    category: string;
    severity: 'error' | 'warning';
    title: string;
}

export class RuntimeSessionFailureError extends Error {
    readonly category: string;
    readonly severity: RuntimeSessionFailure['severity'];

    constructor(failure: RuntimeSessionFailure) {
        super(failure.title);
        this.name = 'RuntimeSessionFailureError';
        this.category = failure.category;
        this.severity = failure.severity;
    }
}

export function fatalRuntimeSessionFailure(failure: RuntimeSessionFailure) {
    return (
        failure.severity === 'error' || failure.category === 'access'
            ? new RuntimeSessionFailureError(failure)
            : null
    ) satisfies RuntimeSessionFailureError | null;
}

import { getDesktopBridge, isElectronDesktopApp } from './desktop-bridge.ts';

const updateRequiredTrpcCode = 'PRECONDITION_FAILED';

export type UpdateRequiredMode = 'desktop-update' | 'reload';

export function updateRequiredMode() {
    return (
        isElectronDesktopApp() && !getDesktopBridge()?.loadsApp ? 'desktop-update' : 'reload'
    ) satisfies UpdateRequiredMode;
}

export function isUpdateRequiredError(error: unknown) {
    return readTrpcCode(error) === updateRequiredTrpcCode;
}

function readTrpcCode(error: unknown) {
    const record = asRecord(error);

    return (
        readNestedString(record, ['data', 'code']) ??
        readNestedString(record, ['shape', 'data', 'code']) ??
        null
    );
}

function asRecord(value: unknown) {
    return (
        value && typeof value === 'object' && !Array.isArray(value)
            ? (value as Record<string, unknown>)
            : null
    ) satisfies Record<string, unknown> | null;
}

function readNestedString(source: Record<string, unknown> | null, path: readonly string[]) {
    let current: unknown = source;

    for (const key of path) {
        current = asRecord(current)?.[key];
    }

    return typeof current === 'string' ? current : null;
}

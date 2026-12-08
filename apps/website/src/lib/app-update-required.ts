import { getDesktopBridge, isElectronDesktopApp } from './desktop-bridge.ts';

const updateRequiredTrpcCode = 'PRECONDITION_FAILED';

export type UpdateRequiredMode = 'desktop-update' | 'reload';

export function updateRequiredMode(): UpdateRequiredMode {
    return isElectronDesktopApp() && !getDesktopBridge()?.loadsApp ? 'desktop-update' : 'reload';
}

export function isUpdateRequiredError(error: unknown): boolean {
    return readTrpcCode(error) === updateRequiredTrpcCode;
}

function readTrpcCode(error: unknown): string | null {
    const record = asRecord(error);

    return (
        readNestedString(record, ['data', 'code']) ??
        readNestedString(record, ['shape', 'data', 'code']) ??
        null
    );
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function readNestedString(
    source: Record<string, unknown> | null,
    path: readonly string[]
): string | null {
    let current: unknown = source;

    for (const key of path) {
        current = asRecord(current)?.[key];
    }

    return typeof current === 'string' ? current : null;
}

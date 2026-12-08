import { expect, test } from 'bun:test';
import { getUpdateStatusMessage } from './update-status.tsx';

test('the update status stays hidden until a check, then reports up to date or the new version', () => {
    expect(getUpdateStatusMessage({ phase: 'idle' }, false)).toBeNull();
    expect(getUpdateStatusMessage({ phase: 'current' }, true)).toEqual({
        detail: 'Up to date',
        tone: 'success',
    });
    expect(getUpdateStatusMessage({ phase: 'available', version: '1.2.4' }, true)).toEqual({
        detail: 'Haus v1.2.4 is available.',
        tone: 'neutral',
    });
});

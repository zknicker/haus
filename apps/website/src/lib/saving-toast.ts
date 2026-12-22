import { toast } from '@heroui/react';
import { saveRefusal } from './save-refusal.ts';

export const nextSessionNote = "Takes effect on each Captain's next session.";

export async function withSavingToast<T>(
    operation: () => Promise<T>,
    options: { successNote?: string } = {}
) {
    const toastId = toast('Saving…', { isLoading: true, timeout: 0 });

    try {
        const result = await operation();
        toast.close(toastId);
        if (options.successNote) {
            toast.success('Saved', { description: options.successNote });
        }
        return result;
    } catch (error) {
        toast.close(toastId);
        showSaveError(error);
        throw error;
    }
}

export async function withSaveErrorToast<T>(operation: () => Promise<T>) {
    try {
        return await operation();
    } catch (error) {
        showSaveError(error);
        throw error;
    }
}

const shownErrors = new WeakSet<Error>();

export function showSaveError(error: unknown) {
    if (!(error instanceof Error)) {
        toast.danger('Save failed', { description: 'Try saving again.' });
        return;
    }
    if (!shownErrors.has(error)) {
        shownErrors.add(error);
        toast.danger('Save failed', { description: saveRefusal(error).message });
    }
}

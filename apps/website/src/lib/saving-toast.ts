import { toast } from '@heroui/react';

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

export function showSaveError(error: unknown) {
    toast.danger('Save failed', {
        description: error instanceof Error ? error.message : 'Try saving again.',
    });
}

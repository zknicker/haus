import { toast } from '@heroui/react';

export function showTaskUpdateError(error: { message: string }) {
    toast.danger('Task update failed', { description: error.message });
}

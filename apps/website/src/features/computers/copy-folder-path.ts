import { toast } from '@heroui/react';
import { writeClipboardText } from '../../lib/clipboard.ts';

export async function copyFolderPath(path: string) {
    try {
        await writeClipboardText(path);
        toast.success('Path copied');
    } catch (error) {
        toast.danger('Could not copy the path', {
            description: error instanceof Error ? error.message : undefined,
        });
    }
}

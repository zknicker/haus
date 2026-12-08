import { toast } from '@heroui/react';
import { writeClipboardText } from '../../lib/clipboard.ts';

export async function copyArtifactLink(url: string, title = 'Link copied') {
    await copyArtifactText(url, title, 'Could not copy the link');
}

export async function copyArtifactPathText(path: string) {
    await copyArtifactText(path, 'Path copied', 'Could not copy the path');
}

export async function copyArtifactText(text: string, title: string, failure: string) {
    try {
        await writeClipboardText(text);
        toast.success(title);
    } catch (error) {
        toast.danger(failure, {
            description: error instanceof Error ? error.message : undefined,
        });
    }
}

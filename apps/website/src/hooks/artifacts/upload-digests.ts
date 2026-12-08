import type { PlannedUpload } from '../../features/artifacts/upload-plan.ts';

export async function uploadDigests(
    uploads: readonly PlannedUpload<File>[]
): Promise<Map<string, string>> {
    const digests = new Map<string, string>();
    for (const upload of uploads) {
        const digest = await crypto.subtle.digest('SHA-256', await upload.file.arrayBuffer());
        digests.set(
            upload.path,
            Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join(
                ''
            )
        );
    }
    return digests;
}

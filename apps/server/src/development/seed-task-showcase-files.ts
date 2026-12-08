import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { and, eq } from 'drizzle-orm';
import type { AttachmentRoot } from '../attachments/attachment-root.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import { attachmentsTable } from '../postgres/schema.ts';
import previewPath from './seed-attachments/cove-avatar-experiment.png' with { type: 'file' };
import { digest, ensureAttachmentBytes } from './seed-chat-attachment.ts';

const attachmentNonce = 'dev-task-showcase-image';
const stagingKey = 'upl_devtaskshowcase1';

export const developmentShowcaseFiles = {
    notes: {
        content: `# Avatar crop review

Three crops for uploaded avatars, judged on a 32px sidebar row and a 96px profile header.

## Circle

- Reads as a person at every size, and matches the presence dot's shape.
- Loses the corners of square logos; acceptable for people, worse for Agents with logo avatars.

## Rounded square

- Keeps logos whole and lines up with channel marks.
- At 32px it reads as a channel, not a person.

## Square

- Crisp, but sits badly beside every other rounded surface in the app.

## Recommendation

Circle for people, rounded square for Agents and channels, so the shape alone says who is who.
`,
        path: 'notes/avatar-crop-review.md',
    },
    page: {
        content: `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Avatar crop states</title>
<style>
  body { margin: 0; padding: 24px; font-family: system-ui, sans-serif; background: #fff; color: #111; }
  h1 { font-size: 18px; margin: 0 0 16px; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
  .card { border: 1px solid #e4e4e7; border-radius: 12px; padding: 16px; }
  .label { font-size: 13px; color: #52525b; margin-bottom: 12px; }
  .row { display: flex; align-items: center; gap: 12px; }
  .mark { background: linear-gradient(135deg, #7c3aed, #f97316); }
  .s32 { width: 32px; height: 32px; }
  .s96 { width: 96px; height: 96px; }
  .circle { border-radius: 50%; }
  .rounded.s32 { border-radius: 8px; }
  .rounded.s96 { border-radius: 24px; }
</style>
</head>
<body>
  <h1>Avatar crop states</h1>
  <div class="grid">
    <div class="card"><div class="label">Circle</div><div class="row"><div class="mark circle s32"></div><div class="mark circle s96"></div></div></div>
    <div class="card"><div class="label">Rounded square</div><div class="row"><div class="mark rounded s32"></div><div class="mark rounded s96"></div></div></div>
    <div class="card"><div class="label">Square</div><div class="row"><div class="mark s32"></div><div class="mark s96"></div></div></div>
  </div>
</body>
</html>
`,
        path: 'workbench/avatar-crop-states.html',
        title: 'Avatar crop states',
    },
} as const;

export async function ensureShowcaseWorkspaceFiles(input: {
    agentId: string;
    computerDataRoot: string;
    serverId: string;
}) {
    const workspace = join(
        input.computerDataRoot,
        'servers',
        input.serverId,
        'agents',
        input.agentId,
        'workspace'
    );
    for (const file of Object.values(developmentShowcaseFiles)) {
        const target = join(workspace, file.path);
        await mkdir(dirname(target), { mode: 0o700, recursive: true });
        try {
            await writeFile(target, file.content, { flag: 'wx', mode: 0o600 });
        } catch (error) {
            if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST')) {
                throw error;
            }
        }
    }
}

export async function attachShowcaseImage(
    tx: HausDatabase,
    input: { agentId: string; chatId: string; messageId: string; serverId: string }
) {
    const bytes = await readPreview();
    await tx.insert(attachmentsTable).values({
        byteSize: bytes.byteLength,
        chatId: input.chatId,
        filename: 'sample-avatar.png',
        id: createOpaqueId('att'),
        mediaType: 'image/png',
        messageId: input.messageId,
        messagePosition: 0,
        readyAt: new Date(),
        serverId: input.serverId,
        sha256: digest(bytes),
        state: 'ready',
        uploadNonce: attachmentNonce,
        uploaderAgentId: input.agentId,
    });
}

export async function ensureShowcaseImageBytes(
    db: HausDatabase,
    root: AttachmentRoot,
    serverId: string
) {
    const [attachment] = await db
        .select({ id: attachmentsTable.id, sha256: attachmentsTable.sha256 })
        .from(attachmentsTable)
        .where(
            and(
                eq(attachmentsTable.serverId, serverId),
                eq(attachmentsTable.uploadNonce, attachmentNonce)
            )
        )
        .limit(1);
    if (!attachment) {
        return;
    }
    const bytes = await readPreview();
    await ensureAttachmentBytes(root, serverId, attachment.id, bytes, digest(bytes), stagingKey);
}

async function readPreview() {
    return new Uint8Array(await Bun.file(previewPath).arrayBuffer());
}

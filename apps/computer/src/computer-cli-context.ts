import { homedir } from 'node:os';
import { join } from 'node:path';
import { AttachmentDaemonProcessRegistry } from './attachment-daemon-process.ts';
import { createAttachmentStore } from './attachment-store.ts';
import { createComputerReporter } from './computer-report.ts';
import { createUsageReporter } from './usage/report.ts';

export const dataRoot = process.env.HAUS_COMPUTER_DATA_ROOT ?? join(homedir(), '.haus', 'computer');
export const sendComputerReport = createComputerReporter(dataRoot);
export const sendUsageReport = createUsageReporter(dataRoot);
export const serverOrigin = process.env.HAUS_SERVER_ORIGIN ?? 'https://haus.chat';
export const {
    findAttachment,
    listAttachments,
    readAttachment,
    readAttachmentRecord,
    writeAttachment,
} = createAttachmentStore(dataRoot);
export const attachmentDaemonProcesses = new AttachmentDaemonProcessRegistry();

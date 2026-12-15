import {
    computerPermissionWatchSchema,
    type ComputerPermissionWatch,
    type ComputerUseReadiness,
} from '@haus/api';
import type { AttachmentConnectionWork } from './attachment-connection-work.ts';
import { sendComputerDiskReport } from './computer-disk.ts';
import { reportStateError } from './computer-report.ts';

export function startComputerReportSchedule(
    work: AttachmentConnectionWork,
    dataRoot: string,
    send: (frame: unknown) => boolean,
    reportUsage: () => Promise<void>,
    reportComputerUse: () => Promise<void>
) {
    work.startLoop('1 hour', () => sendComputerDiskReport(dataRoot, send), reportStateError);
    work.startLoop('2 seconds', reportComputerUse, reportStateError);
    if (process.env.HAUS_COMPUTER_USAGE_DISABLED !== '1') {
        work.startLoop('15 minutes', reportUsage, reportStateError);
    }
}

export function permissionSchedule(
    probe: () => Promise<ComputerUseReadiness | undefined>,
    now = Date.now
) {
    let nextCheck = now() + 60_000;
    let watch: { permission: ComputerPermissionWatch['permission']; until: number } | undefined;
    return {
        receive(frame: unknown) {
            const parsed = computerPermissionWatchSchema.safeParse(frame);
            if (!parsed.success) {
                return false;
            }
            watch = { permission: parsed.data.permission, until: now() + 120_000 };
            return true;
        },
        async tick() {
            const time = now();
            if (watch && time >= watch.until) {
                watch = undefined;
            }
            if (!watch && time < nextCheck) {
                return;
            }
            nextCheck = time + 60_000;
            const pending = watch;
            const readiness = await probe();
            if (pending && pending === watch && readiness?.[pending.permission] === 'granted') {
                watch = undefined;
            }
        },
    };
}

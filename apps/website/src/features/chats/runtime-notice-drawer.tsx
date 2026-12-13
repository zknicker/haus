import { Drawer } from '@heroui/react';
import {
    CompassIcon,
    DatabaseSyncIcon,
    InformationCircleIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import type { HugeiconsIconProps } from '@hugeicons/react';
import { Icon } from '../../components/ui/icon.tsx';
import { formatTimestamp } from '../../lib/format.ts';
import type { TranscriptRow } from './transcript-contract.ts';

type StepIcon = HugeiconsIconProps['icon'];

export type RuntimeNoticeRow = Extract<
    TranscriptRow,
    { kind: 'system'; systemKind: 'runtimeNotice' }
>;
interface RuntimeNoticeSummary {
    description?: string;
    icon: StepIcon;
    label: string;
}

export function getRuntimeNoticeSummary(row: RuntimeNoticeRow) {
    switch (row.runtimeNotice.kind) {
        case 'auto_compaction':
            return {
                description: formatCompactionDescription(row.runtimeNotice.compactionCount),
                icon: DatabaseSyncIcon,
                label: row.runtimeNotice.title,
            } satisfies RuntimeNoticeSummary;
        case 'new_session':
            return {
                description: row.runtimeNotice.sessionId ?? row.runtimeNotice.detail ?? undefined,
                icon: CompassIcon,
                label: row.runtimeNotice.title,
            } satisfies RuntimeNoticeSummary;
        case 'status':
            return {
                description:
                    row.runtimeNotice.text === row.runtimeNotice.title
                        ? undefined
                        : row.runtimeNotice.text,
                icon: InformationCircleIcon,
                label: row.runtimeNotice.title,
            } satisfies RuntimeNoticeSummary;
    }
}

function formatCompactionDescription(count: number | null | undefined) {
    return typeof count === 'number' ? `count ${count}` : undefined;
}

export function SessionNoticeDrawer({
    isOpen,
    onOpenChange,
    row,
}: {
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
    row: RuntimeNoticeRow;
}) {
    return (
        <RuntimeNoticeDrawer
            isOpen={isOpen}
            onOpenChange={onOpenChange}
            row={row}
            summary={getRuntimeNoticeSummary(row)}
        />
    );
}

export function RuntimeNoticeLabel({
    isOpen,
    onOpenChange,
    row,
    summary,
}: {
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
    row: RuntimeNoticeRow;
    summary: RuntimeNoticeSummary;
}) {
    return (
        <>
            <button
                className="hover:text-foreground inline-flex max-w-full min-w-0 items-baseline gap-1.5 text-left"
                data-testid="runtime-notice-trigger"
                onClick={() => onOpenChange(true)}
                type="button"
            >
                <span className="text-muted truncate font-medium">{summary.label}</span>
            </button>
            <RuntimeNoticeDrawer
                isOpen={isOpen}
                onOpenChange={onOpenChange}
                row={row}
                summary={summary}
            />
        </>
    );
}

function RuntimeNoticeDrawer({
    isOpen,
    onOpenChange,
    row,
    summary,
}: {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    row: RuntimeNoticeRow;
    summary: RuntimeNoticeSummary;
}) {
    const details = runtimeNoticeDetails(row);

    return (
        <Drawer.Backdrop isOpen={isOpen} onOpenChange={onOpenChange}>
            <Drawer.Content placement="right">
                <Drawer.Dialog>
                    <Drawer.CloseTrigger />
                    <Drawer.Header>
                        <Icon className="text-muted size-5" icon={summary.icon} strokeWidth={1.6} />
                        <Drawer.Heading>{summary.label}</Drawer.Heading>
                        <p>Notice</p>
                    </Drawer.Header>
                    <Drawer.Body>
                        <div className="flex min-w-0 flex-col gap-5">
                            <div className="card-shell border-separator bg-surface-secondary flex flex-col gap-1 border px-3 py-2.5">
                                {details.map((detail) => (
                                    <RuntimeNoticeMetaRow
                                        key={detail.label}
                                        label={detail.label}
                                        value={detail.value}
                                    />
                                ))}
                            </div>
                            {row.runtimeNotice.text ? (
                                <div className="flex flex-col gap-3">
                                    <div className="flex flex-col gap-1">
                                        <h3 className="text-foreground text-sm font-medium">
                                            Raw engine notice
                                        </h3>
                                        <p className="text-muted max-w-[58ch] text-sm text-pretty">
                                            Original engine text captured before Haus rendered it as
                                            a runtime notice.
                                        </p>
                                    </div>
                                    <div className="card-shell border-separator bg-surface-secondary border px-3 py-2">
                                        <code className="text-foreground font-mono text-sm leading-relaxed break-all">
                                            {row.runtimeNotice.text}
                                        </code>
                                    </div>
                                </div>
                            ) : null}
                        </div>
                    </Drawer.Body>
                </Drawer.Dialog>
            </Drawer.Content>
        </Drawer.Backdrop>
    );
}

function RuntimeNoticeMetaRow({ label, value }: { label: string; value: string }) {
    return (
        <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 text-sm">
            <span className="text-muted">{label}</span>
            <span className="text-foreground min-w-0 break-all">{value}</span>
        </div>
    );
}

function runtimeNoticeDetails(row: RuntimeNoticeRow) {
    const details = [
        { label: 'Notice type', value: formatNoticeKind(row.runtimeNotice.kind) },
        { label: 'Timestamp', value: formatTimestamp(row.timestamp) },
    ];

    if (typeof row.runtimeNotice.compactionCount === 'number') {
        details.push({
            label: 'Count',
            value: String(row.runtimeNotice.compactionCount),
        });
    }

    return details;
}

function formatNoticeKind(kind: RuntimeNoticeRow['runtimeNotice']['kind']) {
    switch (kind) {
        case 'auto_compaction':
            return 'Auto-compaction';
        case 'new_session':
            return 'New session';
        case 'status':
            return 'Status';
    }
}

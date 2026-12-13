import {
    Alert02Icon,
    ArrowShrinkIcon,
    BubbleChatIcon,
    CancelCircleIcon,
    CommandLineIcon,
    File01Icon,
    FileAddIcon,
    FileEditIcon,
    FileSearchIcon,
    FileSyncIcon,
    Globe02Icon,
    Image01Icon,
    Plug01Icon,
    RoboticIcon,
    StopCircleIcon,
    Video01Icon,
    Wrench01Icon,
} from '@hugeicons-pro/core-stroke-rounded';
import type { IconSvgElement } from '@hugeicons/react';
import { type TraceKind, traceToolKind } from './turn-trace-kind.ts';
import type { TurnTraceStatus, TurnTraceToolKind } from './turn-trace-tool-model.ts';

export type TraceIconTone = 'danger' | 'muted' | 'warning' | TraceKind;

export interface TraceMark {
    readonly icon: IconSvgElement;
    readonly tone: TraceIconTone;
}

const kindIcons: Record<TurnTraceToolKind, IconSvgElement> = {
    compaction: ArrowShrinkIcon,
    'file-change': FileSyncIcon,
    'file-edit': FileEditIcon,
    'file-read': File01Icon,
    'file-write': FileAddIcon,
    generic: Wrench01Icon,
    image: Image01Icon,
    mcp: Plug01Icon,
    message: BubbleChatIcon,
    search: FileSearchIcon,
    shell: CommandLineIcon,
    subagent: RoboticIcon,
    web: Globe02Icon,
};

export function traceMark(
    kind: TurnTraceToolKind,
    status: TurnTraceStatus,
    media: 'image' | 'video' | null = null
) {
    if (status === 'failed') {
        return { icon: CancelCircleIcon, tone: 'danger' } satisfies TraceMark;
    }
    if (status === 'warning') {
        return { icon: Alert02Icon, tone: 'warning' } satisfies TraceMark;
    }
    if (status === 'interrupted') {
        return { icon: StopCircleIcon, tone: 'muted' } satisfies TraceMark;
    }
    return {
        icon: media === 'video' ? Video01Icon : kindIcons[kind],
        tone: traceToolKind(kind),
    } satisfies TraceMark;
}

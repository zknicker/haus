import { FileEditIcon } from '@hugeicons-pro/core-stroke-rounded';
import { getToolTarget, InlineToolLabel, ToolTimelineStep } from './tool-summary.tsx';
import type { ToolStepRendererProps } from './types.ts';

export function WorkspaceChangesToolStep({
    animateEnter,
    chatId,
    index,
    isLast,
    row,
}: ToolStepRendererProps) {
    return (
        <ToolTimelineStep
            animateEnter={animateEnter}
            chatId={chatId}
            icon={FileEditIcon}
            index={index}
            isLast={isLast}
            label={<InlineToolLabel row={row} target={getToolTarget(row)} verb="Changed" />}
            row={row}
        />
    );
}

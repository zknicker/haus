import type { LiveAction } from '@haus/api';
import type * as React from 'react';
import { LoadingMark } from '../../../components/ui/loading-mark.tsx';
import { cn } from '../../../lib/utils.ts';
import { screenInput } from './screen-input.ts';

export function LiveStage({
    canvas,
    className,
    control,
    error,
    inputLabel,
    onGiveBack,
    keyboard,
    ready,
    send,
}: {
    canvas: React.RefObject<HTMLCanvasElement | null>;
    className: string;
    control: boolean;
    error: string;
    inputLabel: string;
    onGiveBack?: () => void;
    keyboard: React.RefObject<HTMLTextAreaElement | null>;
    ready: boolean;
    send: (action: LiveAction) => void;
}) {
    return (
        <div className={cn('bg-surface relative min-h-0 overflow-hidden', className)}>
            <canvas
                ref={canvas}
                aria-label="Live screen"
                className="block size-full object-contain"
            />
            {control ? (
                <textarea
                    {...screenInput(send, canvas)}
                    onKeyDownCapture={(event) => {
                        if (onGiveBack && event.key === 'Escape' && event.shiftKey) {
                            event.preventDefault();
                            event.stopPropagation();
                            onGiveBack();
                        }
                    }}
                    aria-label={inputLabel}
                    autoCapitalize="off"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    ref={keyboard}
                    className="absolute inset-0 size-full cursor-default touch-none resize-none opacity-0"
                />
            ) : null}
            {!ready ? (
                <div className="bg-surface absolute inset-0 grid place-content-center overflow-auto p-3 text-sm break-words">
                    {error ? (
                        <p role="alert">{error}</p>
                    ) : (
                        <div className="text-muted flex items-center gap-2" role="status">
                            <LoadingMark aria-hidden />
                            Connecting…
                        </div>
                    )}
                </div>
            ) : null}
        </div>
    );
}

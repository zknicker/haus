import type { LiveAction } from '@haus/api';
import type * as React from 'react';

interface Point {
    clientX: number;
    clientY: number;
}
export function screenPosition(
    rect: Pick<DOMRect, 'width' | 'height' | 'left' | 'top'>,
    width: number,
    height: number,
    event: Point
) {
    if (!width || !height || !rect.width || !rect.height) {
        return null;
    }
    const scale = Math.min(rect.width / width, rect.height / height);
    const x = (event.clientX - rect.left - rect.width / 2) / (width * scale) + 0.5;
    const y = (event.clientY - rect.top - rect.height / 2) / (height * scale) + 0.5;
    return x < 0 || x > 1 || y < 0 || y > 1 ? null : { x, y };
}

type Send = (action: LiveAction) => void;
export function screenInput(send: Send, canvas: React.RefObject<HTMLCanvasElement | null>) {
    function position(event: Point) {
        const area = canvas.current;
        return area && screenPosition(area.getBoundingClientRect(), area.width, area.height, event);
    }
    const release = () => send({ kind: 'input', event: { kind: 'release' } });
    const pointer =
        (phase: 'down' | 'move' | 'up') => (event: React.PointerEvent<HTMLTextAreaElement>) => {
            if (!event.isPrimary || event.button > 2) {
                return;
            }
            const point = position(event);
            if (!point) {
                if (phase === 'up') {
                    release();
                }
                return;
            }
            if (phase === 'down') {
                event.currentTarget.setPointerCapture(event.pointerId);
                event.currentTarget.focus();
            }
            event.preventDefault();
            send({
                kind: 'input',
                event: {
                    kind: 'pointer',
                    phase,
                    ...point,
                    buttons: event.buttons & 7,
                    button: Math.max(event.button, 0),
                },
            });
        };
    function key(down: boolean) {
        return (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
            if (
                event.nativeEvent.isComposing ||
                event.key === 'Unidentified' ||
                event.key === 'Process'
            ) {
                return;
            }
            if (event.key === 'Escape' && event.shiftKey) {
                return;
            }
            if ((event.metaKey || event.ctrlKey) && event.code === 'KeyV') {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            const modifiers =
                Number(event.altKey) +
                2 * Number(event.ctrlKey) +
                4 * Number(event.metaKey) +
                8 * Number(event.shiftKey);
            send({
                kind: 'input',
                event: {
                    kind: 'key',
                    key: event.key,
                    code: event.code,
                    keyCode: event.keyCode,
                    modifiers,
                    down,
                },
            });
        };
    }
    function text(value: string) {
        if (value && value.length <= 2048) {
            send({ kind: 'input', event: { kind: 'text', text: value } });
        }
    }
    return {
        onBlur: release,
        onPointerCancel: release,
        onPointerDown: pointer('down'),
        onPointerUp: pointer('up'),
        onPointerMove: pointer('move'),
        onKeyDown: key(true),
        onKeyUp: key(false),
        onContextMenu: (event: React.MouseEvent) => event.preventDefault(),
        onPaste: (event: React.ClipboardEvent) => {
            event.preventDefault();
            text(event.clipboardData.getData('text/plain'));
        },
        onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => {
            text(event.currentTarget.value);
            event.currentTarget.value = '';
        },
        onWheel: (event: React.WheelEvent) => {
            const point = position(event);
            const limit = (value: number) => Math.max(-4096, Math.min(4096, Math.round(value)));
            if (point) {
                send({
                    kind: 'input',
                    event: {
                        kind: 'wheel',
                        ...point,
                        dx: limit(event.deltaX),
                        dy: limit(event.deltaY),
                    },
                });
            }
        },
    };
}

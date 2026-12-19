import type { MessageCause } from '@haus/api';
import { FlashIcon, LightbulbIcon } from '@hugeicons-pro/core-solid-rounded';
import { identityMarkRadius } from '../../../components/ui/entity-avatar.tsx';
import { Icon } from '../../../components/ui/icon.tsx';

export type AutomationKeycapMark =
    | { kind: 'insight' }
    | { hour: string; kind: 'reminder' }
    | { icon?: Parameters<typeof Icon>[0]['icon']; kind: 'trigger' };

export function AutomationKeycap({ mark, size }: { mark: AutomationKeycapMark; size: number }) {
    return (
        <span
            aria-hidden="true"
            className="flex shrink-0 flex-col overflow-hidden bg-(image:--automation-keycap-face) shadow-(--automation-keycap-shadow)"
            data-automation-keycap={mark.kind}
            style={{ borderRadius: identityMarkRadius(size), height: size, width: size }}
        >
            <AutomationKeycapFace mark={mark} size={size} />
        </span>
    );
}

export function AutomationKeycapFace({ mark, size }: { mark: AutomationKeycapMark; size: number }) {
    const inset = { paddingBottom: size * 0.1 };
    if (mark.kind === 'reminder') {
        return (
            <>
                <span
                    className="bg-reminder-mark w-full shrink-0"
                    style={{ height: size * 0.275 }}
                />
                <span
                    className="text-foreground grid w-full flex-1 place-items-center leading-none font-bold tracking-tight tabular-nums"
                    style={{ ...inset, fontSize: size * 0.6 }}
                >
                    {mark.hour}
                </span>
            </>
        );
    }
    const glyph = Math.round(size * 0.55);
    return (
        <span
            className="text-automation-keycap-ink-trigger grid w-full flex-1 place-items-center"
            style={inset}
        >
            <Icon
                icon={mark.kind === 'insight' ? LightbulbIcon : (mark.icon ?? FlashIcon)}
                size={glyph}
                style={{ height: glyph, width: glyph }}
            />
        </span>
    );
}

export function keycapHour(value: string, timeZone?: string) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return '';
    }
    return (
        new Intl.DateTimeFormat('en-US', { hour: 'numeric', hour12: true, timeZone })
            .formatToParts(date)
            .find((part) => part.type === 'hour')?.value ?? ''
    );
}

export function causeKeycapMark(cause: MessageCause) {
    if (
        cause.kind === 'trigger' &&
        cause.attribution === 'explicit' &&
        cause.fireId.startsWith('trf_insight_')
    ) {
        return { kind: 'insight' } satisfies AutomationKeycapMark;
    }
    return (
        cause.kind === 'reminder'
            ? { hour: keycapHour(cause.firedAt), kind: 'reminder' }
            : { kind: 'trigger' }
    ) satisfies AutomationKeycapMark;
}

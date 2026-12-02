import { HausMascot } from '../../components/haus-mascot.tsx';

export function NotificationMock({ body, title }: { body: string; title: string }) {
    return (
        <div
            aria-label={`Notification: ${title}`}
            className="bg-overlay shadow-overlay flex w-[360px] items-start gap-3 rounded-3xl p-3.5"
            role="img"
        >
            <span className="bg-default flex size-10 shrink-0 items-center justify-center rounded-xl">
                <HausMascot aria-hidden="true" fill="iridescent" size={26} />
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-baseline justify-between gap-2">
                    <span className="text-foreground truncate text-sm font-semibold">{title}</span>
                    <span className="text-muted shrink-0 text-xs">now</span>
                </div>
                <span className="text-foreground text-sm leading-snug">{body}</span>
            </div>
        </div>
    );
}

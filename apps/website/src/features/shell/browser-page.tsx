import * as React from 'react';
import {
    type BrowserPageSnapshot,
    useBrowserViewBounds,
} from '../../hooks/browser/use-browser-view-bounds.ts';
import type { BrowserTab } from '../../lib/desktop-browser.ts';
import { cn } from '../../lib/utils.ts';
import { BrowserFindBar } from './browser-find-bar.tsx';
import { BrowserWorkspaceToolbar } from './browser-workspace-toolbar.tsx';

export function BrowserPage({
    className,
    tab,
    shared = false,
}: {
    className?: string;
    tab: BrowserTab;
    shared?: boolean;
}) {
    const host = React.useRef<HTMLDivElement>(null);
    const snapshot = useBrowserViewBounds(host, tab.id, tab.error !== null);
    return (
        <section
            aria-label={`Browser: ${tab.title}`}
            className={cn('bg-background flex min-h-0 flex-col', className)}
            data-browser-page={tab.id}
        >
            {shared ? null : <BrowserWorkspaceToolbar tab={tab} />}
            <BrowserFindBar tab={tab} />
            <div
                className="relative min-h-0 flex-1 overflow-hidden"
                data-browser-view-host=""
                ref={host}
            >
                {snapshot ? <BrowserSnapshot snapshot={snapshot} /> : null}
                {tab.error ? (
                    <p className="text-muted p-6 text-sm" role="alert">
                        {shared
                            ? 'This page couldn’t load in the shared tab.'
                            : tab.error + '. Reload or open this page in your default browser.'}
                    </p>
                ) : null}
            </div>
        </section>
    );
}

function BrowserSnapshot({ snapshot }: { snapshot: BrowserPageSnapshot }) {
    return (
        <img
            alt=""
            className="pointer-events-none absolute top-0 left-0 max-w-none select-none"
            draggable={false}
            height={snapshot.height}
            src={snapshot.src}
            style={{ width: snapshot.width, height: snapshot.height }}
            width={snapshot.width}
        />
    );
}

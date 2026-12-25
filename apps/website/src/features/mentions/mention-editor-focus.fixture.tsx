import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { DesktopPanesContext } from '../../hooks/desktop-panes/desktop-panes-context.ts';
import { PaneContext } from '../../hooks/desktop-panes/pane-presence.ts';
import { app, paneWindow } from '../../test-support/desktop-panes.ts';
import { MentionEditor } from './mention-editor.tsx';

const { panes } = paneWindow();
panes.openOnRight(app('tasks/abc'));

function LeftChat({ title }: { title: string }) {
    const [value, setValue] = React.useState('');
    return (
        <MentionEditor
            ariaLabel={`Message ${title}`}
            autoFocus
            name="message"
            onActiveQueryChange={() => undefined}
            onChange={setValue}
            onKeyDown={() => false}
            value={value}
        />
    );
}

function TwoSides() {
    const [title, setTitle] = React.useState<string | null>(null);
    return (
        <DesktopPanesContext value={panes}>
            <button onClick={() => setTitle('Old name')} type="button">
                Load
            </button>
            <button onClick={() => setTitle('New name')} type="button">
                Rename
            </button>
            <button onClick={() => panes.focusPane('primary')} type="button">
                Go left
            </button>
            <PaneContext value="primary">{title ? <LeftChat title={title} /> : null}</PaneContext>
            <input aria-label="Right side" />
        </DesktopPanesContext>
    );
}

const mount = document.querySelector('#root');
if (mount) {
    createRoot(mount).render(<TwoSides />);
}

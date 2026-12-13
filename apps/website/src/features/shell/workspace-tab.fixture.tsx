import * as React from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { WorkspaceTabLabel } from './workspace-tab.tsx';

function WorkspaceTabFixture() {
    const [title, setTitle] = React.useState('general');
    return (
        <>
            <WorkspaceTabLabel>{title}</WorkspaceTabLabel>
            <button
                type="button"
                onClick={() => {
                    flushSync(() => setTitle('a much longer channel name'));
                    const label = document.querySelector('.workspace-tab__label');
                    document.documentElement.dataset.overflowAtCommit = String(
                        label?.hasAttribute('data-overflowing') ?? false
                    );
                }}
            >
                Rename tab
            </button>
        </>
    );
}

const mount = document.querySelector('#root');
if (mount) {
    createRoot(mount).render(<WorkspaceTabFixture />);
}

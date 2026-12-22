import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { useLibrarySelection } from './use-library-selection.ts';

function Shelf() {
    const list = React.useRef<HTMLDivElement>(null);
    const [rows, setRows] = React.useState(['apple', 'banana']);
    const [renaming, setRenaming] = React.useState<string | null>(null);
    const selection = useLibrarySelection('shelf', list, rows);
    const change = (from: string, to: string) =>
        setRows((current) => current.map((row) => (row === from ? to : row)));
    return (
        <>
            <div ref={list}>
                {rows.map((row) => (
                    <div data-key={row} key={row} role="row" tabIndex={-1}>
                        {renaming === row ? (
                            <input
                                aria-label="Name"
                                autoFocus
                                defaultValue={row}
                                onKeyDown={(event) => {
                                    if (event.key === 'Enter') {
                                        const to = event.currentTarget.value;
                                        change(row, to);
                                        selection.pick('shelf', to);
                                        setRenaming(null);
                                    }
                                }}
                            />
                        ) : (
                            row
                        )}
                    </div>
                ))}
            </div>
            <button onClick={() => setRenaming('apple')} type="button">
                Rename apple
            </button>
            <button
                onFocus={(event) => event.currentTarget.blur()}
                onMouseDown={(event) => {
                    event.preventDefault();
                    change('zebra', 'apple');
                    selection.follow('zebra', 'apple');
                }}
                type="button"
            >
                Refuse
            </button>
        </>
    );
}

const root = document.getElementById('root');
if (!root) {
    throw new Error('Root element not found.');
}
createRoot(root).render(<Shelf />);

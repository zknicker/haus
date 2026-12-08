import { ComboBox, Input, ListBox } from '@heroui/react';
import * as React from 'react';
import { ComboBoxStateContext, type Key } from 'react-aria-components';
import {
    type BrowserHistoryEntry,
    removeBrowserHistoryEntry,
} from '../../hooks/browser/use-browser-history.ts';
import { BrowserAddressSuggestionRow } from './browser-address-suggestion-row.tsx';
import { selectBrowserAddressSuggestions } from './browser-address-suggestions.ts';

export function BrowserWorkspaceAddress({
    address,
    editing,
    history,
    onChange,
    onEdit,
    onRest,
    onNavigate,
    id,
}: {
    address: string;
    editing: boolean;
    history: BrowserHistoryEntry[];
    onChange: (value: string) => void;
    onEdit: () => void;
    onRest: () => void;
    onNavigate: (value: string) => void;
    id: string;
}) {
    const input = React.useRef<HTMLInputElement>(null);
    const focusedByPointer = React.useRef(false);
    // WARNING: React Aria re-dispatches focus on the field whenever the highlight clears; track real focus only.
    const focused = React.useRef(false);
    const tabbing = React.useRef(false);
    const [typed, setTyped] = React.useState(false);
    const [dismissed, setDismissed] = React.useState(false);
    React.useLayoutEffect(() => {
        if (editing) {
            input.current?.select();
        }
    }, [editing]);
    const suggestions = React.useMemo(() => {
        if (!editing || dismissed || (!typed && address === '')) {
            return [];
        }
        return selectBrowserAddressSuggestions({
            history,
            pageUrl: address,
            query: typed ? address : null,
        });
    }, [address, dismissed, editing, history, typed]);
    const navigate = (value: string) => {
        onNavigate(value);
        input.current?.blur();
    };
    const forget = (event: React.KeyboardEvent, highlighted: string | null) => {
        const suggestion = suggestions.find((row) => row.id === highlighted);
        if (suggestion?.kind === 'history') {
            event.preventDefault();
            removeBrowserHistoryEntry(suggestion.entry.url);
        }
    };
    const restore = () => {
        onEdit();
        setTyped(false);
        requestAnimationFrame(() => input.current?.select());
    };
    return (
        <ComboBox
            allowsCustomValue
            aria-label="Page address"
            className="browser-address"
            fullWidth
            inputValue={address}
            items={suggestions}
            menuTrigger="manual"
            onInputChange={(value) => {
                // WARNING: React Aria can resync the text after blur; only the focused field edits the draft.
                if (document.activeElement === input.current) {
                    onChange(value);
                    setTyped(true);
                    setDismissed(false);
                }
            }}
            onSelectionChange={(key) => {
                // WARNING: React Aria commits the highlighted row on Tab; Tab only moves focus here.
                const suggestion = suggestions.find((row) => row.id === key);
                if (suggestion && !tabbing.current) {
                    navigate(suggestion.value);
                }
            }}
            selectedKey={null}
        >
            <AddressMenuSync
                highlight={typed ? (suggestions[0]?.id ?? null) : null}
                open={suggestions.length > 0}
            />
            <Input
                id={id}
                onBlur={(event) => {
                    if (!movesIntoList(event)) {
                        focused.current = false;
                        onRest();
                    }
                }}
                onFocus={(event) => {
                    if (focused.current || movesIntoList(event)) {
                        return;
                    }
                    focused.current = true;
                    tabbing.current = false;
                    setTyped(false);
                    setDismissed(false);
                    if (!editing) {
                        onEdit();
                    }
                }}
                onKeyDown={(event) => {
                    const target = event.currentTarget;
                    const highlighted = highlightedKey(target);
                    if (
                        event.key === 'Enter' &&
                        !event.nativeEvent.isComposing &&
                        highlighted === null
                    ) {
                        event.preventDefault();
                        if (address.trim()) {
                            navigate(address.trim());
                        }
                    } else if (event.key === 'Escape') {
                        setDismissed(true);
                        if (typed || target.getAttribute('aria-expanded') !== 'true') {
                            restore();
                        }
                    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                        setDismissed(false);
                    } else if (event.key === 'Delete' && event.shiftKey) {
                        forget(event, highlighted);
                    }
                }}
                onKeyDownCapture={(event) => {
                    tabbing.current = event.key === 'Tab';
                }}
                onMouseDown={() => {
                    focusedByPointer.current = !editing;
                }}
                onMouseUp={(event) => {
                    if (focusedByPointer.current) {
                        focusedByPointer.current = false;
                        event.preventDefault();
                    }
                }}
                placeholder="Search or enter a URL"
                ref={input}
            />
            <ComboBox.Popover className="browser-address-popover">
                <ListBox items={suggestions}>
                    {(suggestion) => <BrowserAddressSuggestionRow suggestion={suggestion} />}
                </ListBox>
            </ComboBox.Popover>
        </ComboBox>
    );
}

function AddressMenuSync({ open, highlight }: { open: boolean; highlight: Key | null }) {
    const state = React.useContext(ComboBoxStateContext);
    React.useLayoutEffect(() => {
        if (!state) {
            return;
        }
        if (open !== state.isOpen) {
            if (open) {
                state.open(null, 'manual');
            } else {
                state.close();
            }
        }
        const focused = state.selectionManager.focusedKey;
        if (
            open &&
            focused !== highlight &&
            (focused === null || !state.collection.getItem(focused))
        ) {
            state.selectionManager.setFocusedKey(highlight);
        }
    }, [highlight, open, state]);
    return null;
}

function movesIntoList(event: React.FocusEvent) {
    const other = event.relatedTarget;
    return other instanceof Element && other.closest('[role="listbox"]') !== null;
}

function highlightedKey(input: HTMLInputElement) {
    const id = input.getAttribute('aria-activedescendant');
    const row = id ? document.getElementById(id) : null;
    return row instanceof HTMLElement ? (row.dataset.key ?? null) : null;
}

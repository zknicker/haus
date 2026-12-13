import {
    createContext,
    type PropsWithChildren,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
} from 'react';
import { isCommandMenuKey } from './command-menu-key.ts';

interface CommandMenuValue {
    close: () => void;
    isOpen: boolean;
    open: () => void;
    query: string;
    setOpen: (isOpen: boolean) => void;
    setQuery: (query: string) => void;
}

const CommandMenuContext = createContext<CommandMenuValue | null>(null);

export function CommandMenuProvider({ children }: PropsWithChildren) {
    const [isOpen, setIsOpen] = useState(false);
    const [query, setQuery] = useState('');

    const open = useCallback(() => {
        setQuery('');
        setIsOpen(true);
    }, []);
    const close = useCallback(() => setIsOpen(false), []);
    const setOpen = useCallback(
        (nextOpen: boolean) => {
            if (nextOpen) {
                open();
                return;
            }
            close();
        },
        [close, open]
    );

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (isCommandMenuKey(event)) {
                event.preventDefault();
                setOpen(!isOpen);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, setOpen]);

    const value = useMemo<CommandMenuValue>(
        () => ({ close, isOpen, open, query, setOpen, setQuery }),
        [close, isOpen, open, query, setOpen]
    );

    return <CommandMenuContext.Provider value={value}>{children}</CommandMenuContext.Provider>;
}

export function useCommandMenu() {
    const value = useContext(CommandMenuContext);

    if (!value) {
        throw new Error('useCommandMenu must be used inside CommandMenuProvider.');
    }

    return value;
}

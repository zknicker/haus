import { Button } from '@heroui/react';
import { useSearchParams } from 'react-router-dom';

export function ClearFiltersButton({
    names,
    variant = 'ghost',
}: {
    names: readonly string[];
    variant?: 'ghost' | 'secondary';
}) {
    const [, setParams] = useSearchParams();
    return (
        <Button
            onPress={() =>
                setParams(
                    (params) => {
                        const next = new URLSearchParams(params);
                        for (const name of names) {
                            next.delete(name);
                        }
                        return next;
                    },
                    { replace: true }
                )
            }
            size="sm"
            variant={variant}
        >
            Clear filters
        </Button>
    );
}

export function useSetSearchParam() {
    const [, setParams] = useSearchParams();
    return (name: string, value: null | string) =>
        setParams(
            (params) => {
                const next = new URLSearchParams(params);
                if (value === null) {
                    next.delete(name);
                } else {
                    next.set(name, value);
                }
                return next;
            },
            { replace: true }
        );
}

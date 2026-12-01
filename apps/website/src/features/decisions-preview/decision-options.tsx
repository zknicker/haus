import { ListView } from '@heroui-pro/react';
import { cn } from '../../lib/utils.ts';

export function DecisionOptions({
    onAnswer,
    options,
}: {
    onAnswer: (option: string) => void;
    options: readonly string[];
}) {
    return (
        <ListView
            aria-label="Options"
            onAction={(key) => onAnswer(String(key))}
            variant="secondary"
        >
            {options.map((option, index) => (
                <ListView.Item id={option} key={option} textValue={option}>
                    <ListView.ItemContent className="items-center gap-3">
                        <span
                            aria-hidden="true"
                            className={cn(
                                'flex size-6 shrink-0 items-center justify-center rounded-md text-sm font-medium tabular-nums',
                                index === 0
                                    ? 'bg-accent text-accent-foreground'
                                    : 'bg-default text-muted'
                            )}
                        >
                            {index + 1}
                        </span>
                        <ListView.Title className={cn(index === 0 && 'font-semibold')}>
                            {option}
                        </ListView.Title>
                    </ListView.ItemContent>
                </ListView.Item>
            ))}
        </ListView>
    );
}

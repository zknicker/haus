import { Label, ListBox } from '@heroui/react';
import { cn } from '../../lib/utils.ts';

const somethingElse = 'something-else';

export function DecisionChatOptions({
    interactive,
    onAnswer,
    onSomethingElse,
    options,
}: {
    interactive: boolean;
    onAnswer: (answer: string) => void;
    onSomethingElse: () => void;
    options: readonly string[];
}) {
    if (!interactive) {
        return (
            <ol aria-label="Options" className="flex flex-col gap-[3px] p-[3px]">
                {options.map((option, index) => (
                    <li className="flex items-center px-[6px] py-[4.5px]" key={option}>
                        <OptionRow index={index} label={option} />
                    </li>
                ))}
            </ol>
        );
    }
    return (
        <ListBox
            aria-label="Options"
            onAction={(key) => (key === somethingElse ? onSomethingElse() : onAnswer(String(key)))}
            selectionMode="none"
        >
            {options.map((option, index) => (
                <ListBox.Item id={option} key={option} textValue={option}>
                    <OptionRow index={index} label={option} />
                </ListBox.Item>
            ))}
            <ListBox.Item id={somethingElse} textValue="Something else">
                <OptionRow index={options.length} label="Something else" muted />
            </ListBox.Item>
        </ListBox>
    );
}

function OptionRow({
    index,
    label,
    muted = false,
}: {
    index: number;
    label: string;
    muted?: boolean;
}) {
    const recommended = index === 0;
    return (
        <span className="flex min-w-0 items-center gap-3">
            <span
                aria-hidden="true"
                className={cn(
                    'flex size-5 shrink-0 items-center justify-center rounded-md text-xs font-medium',
                    recommended
                        ? 'bg-accent-soft text-accent'
                        : 'border-separator text-muted border'
                )}
            >
                {String.fromCharCode(65 + index)}
            </span>
            <Label
                className={cn(
                    'text-sm',
                    muted ? 'text-muted' : 'text-foreground',
                    recommended && 'font-medium'
                )}
            >
                {label}
            </Label>
        </span>
    );
}

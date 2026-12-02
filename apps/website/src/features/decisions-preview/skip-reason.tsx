import { Button, Input, Popover, Tag, TagGroup, TextField, Tooltip } from '@heroui/react';
import { Tick02Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';

export const skipReasons = [
    'Ask someone else',
    'Not needed anymore',
    'You decide',
    'Too early',
] as const;

export function SkipButton({
    isOpen,
    onOpenChange,
    onSkip,
}: {
    isOpen?: boolean;
    onOpenChange?: (open: boolean) => void;
    onSkip: (reason: string) => void;
}) {
    const [localOpen, setLocalOpen] = React.useState(false);
    const open = isOpen ?? localOpen;
    const setOpen = (next: boolean) => {
        setLocalOpen(next);
        onOpenChange?.(next);
    };
    return (
        <Popover isOpen={open} onOpenChange={setOpen}>
            <Tooltip>
                <Button aria-label="Skip, this didn't need me" isIconOnly size="sm" variant="ghost">
                    <Icon aria-hidden="true" className="text-muted" icon={Tick02Icon} size={16} />
                </Button>
                <Tooltip.Content>Skip, this didn't need me</Tooltip.Content>
            </Tooltip>
            <Popover.Content className="w-80" placement="bottom end">
                <Popover.Dialog aria-label="Why didn't this need you?">
                    <SkipReasonPanel
                        onSkip={(reason) => {
                            setOpen(false);
                            onSkip(reason);
                        }}
                    />
                </Popover.Dialog>
            </Popover.Content>
        </Popover>
    );
}

export function SkipReasonPanel({ onSkip }: { onSkip: (reason: string) => void }) {
    const [reason, setReason] = React.useState<string | null>(null);
    const [note, setNote] = React.useState('');
    const text = note.trim();
    const answer = reason && text ? `${reason}: ${text}` : (reason ?? text);
    return (
        <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
                event.preventDefault();
                if (answer) {
                    onSkip(answer);
                }
            }}
        >
            <p className="text-foreground text-sm font-medium">Why didn't this need you?</p>
            <TagGroup
                aria-label="Reason"
                onSelectionChange={(keys) => {
                    const [key] = keys === 'all' ? [] : [...keys];
                    setReason(key === undefined ? null : String(key));
                }}
                selectedKeys={reason ? [reason] : []}
                selectionMode="single"
                size="sm"
            >
                <TagGroup.List>
                    {skipReasons.map((entry) => (
                        <Tag id={entry} key={entry}>
                            {entry}
                        </Tag>
                    ))}
                </TagGroup.List>
            </TagGroup>
            <TextField aria-label="Add a note" name="note" onChange={setNote} value={note}>
                <Input placeholder="Add a note (optional)" />
            </TextField>
            <Button
                className="self-end"
                isDisabled={!answer}
                size="sm"
                type="submit"
                variant="secondary"
            >
                Skip
            </Button>
        </form>
    );
}

import { Button, Popover } from '@heroui/react';
import type { ReactNode } from 'react';
import * as React from 'react';

export function ActivityStripPopover({
    children,
    heading,
    label,
    trigger,
}: {
    children: (close: () => void) => ReactNode;
    heading: string;
    label: string;
    trigger: ReactNode;
}) {
    const [isOpen, setOpen] = React.useState(false);

    return (
        <Popover isOpen={isOpen} onOpenChange={setOpen}>
            <Button aria-label={label} size="sm" variant="ghost">
                {trigger}
            </Button>
            <Popover.Content className="w-[min(20rem,calc(100vw-2rem))]" placement="bottom end">
                <Popover.Dialog className="flex max-h-[min(28rem,70vh)] flex-col gap-3 overflow-y-auto">
                    <Popover.Heading>{heading}</Popover.Heading>
                    {children(() => setOpen(false))}
                </Popover.Dialog>
            </Popover.Content>
        </Popover>
    );
}

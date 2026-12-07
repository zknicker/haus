import { EmojiPicker } from '@heroui-pro/react';
import { Tooltip } from '@heroui/react';
import { SmilePlusIcon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { reactionEmojiCatalog } from '../reactions/reaction-emoji-catalog.ts';

export function MessageReactionPicker({ onPick }: { onPick: (emoji: string) => void }) {
    const [open, setOpen] = React.useState(false);

    return (
        <Tooltip closeDelay={0}>
            <Tooltip.Trigger className="flex" role="presentation" tabIndex={-1}>
                <EmojiPicker
                    aria-label="Add reaction"
                    isOpen={open}
                    onOpenChange={setOpen}
                    onSelectionChange={(key) => {
                        if (typeof key === 'string') {
                            setOpen(false);
                            onPick(key);
                        }
                    }}
                    selectedKey={null}
                >
                    <EmojiPicker.Trigger
                        aria-label="Add reaction"
                        className="button button--icon-only button--md button--ghost text-muted"
                    >
                        <Icon className="size-[17px]" icon={SmilePlusIcon} strokeWidth={1.75} />
                    </EmojiPicker.Trigger>
                    <EmojiPicker.Popover placement="bottom end">
                        <EmojiPicker.Content>
                            <EmojiPicker.Grid items={reactionEmojiCatalog}>
                                {(item) => (
                                    <EmojiPicker.Item id={item.emoji} textValue={item.name}>
                                        {item.emoji}
                                    </EmojiPicker.Item>
                                )}
                            </EmojiPicker.Grid>
                        </EmojiPicker.Content>
                    </EmojiPicker.Popover>
                </EmojiPicker>
            </Tooltip.Trigger>
            <Tooltip.Content>Add reaction</Tooltip.Content>
        </Tooltip>
    );
}

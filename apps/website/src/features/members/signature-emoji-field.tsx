import { EmojiPicker } from '@heroui-pro/react';
import { ArrowRight01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { CellRow } from '../../components/ui/cell-row.tsx';
import { Icon } from '../../components/ui/icon.tsx';
import { reactionEmojiCatalog } from '../chats/reactions/reaction-emoji-catalog.ts';

/** What an Agent without a signature emoji reacts with when it picks up a message. */
const DEFAULT_SIGNATURE_EMOJI = '👀';

export function SignatureEmojiCell({
    onChange,
    value,
}: {
    onChange: (value: string | null) => void;
    value: string | null;
}) {
    const shown = value ?? DEFAULT_SIGNATURE_EMOJI;
    return (
        <CellRow label="Signature emoji">
            <EmojiPicker
                aria-label="Signature emoji"
                onSelectionChange={(key) => {
                    if (typeof key === 'string') {
                        onChange(key === DEFAULT_SIGNATURE_EMOJI ? null : key);
                    }
                }}
                selectedKey={shown}
                size="sm"
            >
                <EmojiPicker.Trigger className="cell-row__trigger">
                    <span className="cell-row__value">
                        <EmojiPicker.Value>{() => shown}</EmojiPicker.Value>
                    </span>
                    <Icon
                        aria-hidden="true"
                        className="cell-row__indicator"
                        icon={ArrowRight01Icon}
                    />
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
        </CellRow>
    );
}

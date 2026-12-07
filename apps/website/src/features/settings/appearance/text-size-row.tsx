import { ItemCard } from '@heroui-pro/react';
import { Label, ListBox, Select } from '@heroui/react';
import { selectTextSize, useTextSize } from '../../../hooks/shell/use-text-size.ts';
import { parseTextSize, type TextSize, textSizes } from '../../../lib/text-size.ts';

export function TextSizeRow() {
    return <TextSizeField size={useTextSize()} />;
}

export function TextSizeField({ size }: { size: TextSize }) {
    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Title>Text size</ItemCard.Title>
            </ItemCard.Content>
            <ItemCard.Action>
                <Select
                    aria-label="Text size"
                    onChange={applyTextSize}
                    value={size}
                    variant="secondary"
                >
                    <Select.Trigger>
                        <Select.Value />
                        <Select.Indicator />
                    </Select.Trigger>
                    <Select.Popover>
                        <ListBox>
                            {textSizes.map((option) => (
                                <ListBox.Item
                                    id={option.id}
                                    key={option.id}
                                    textValue={option.label}
                                >
                                    <Label>{option.label}</Label>
                                    <ListBox.ItemIndicator />
                                </ListBox.Item>
                            ))}
                        </ListBox>
                    </Select.Popover>
                </Select>
            </ItemCard.Action>
        </ItemCard>
    );
}

export function applyTextSize(value: unknown) {
    const next = parseTextSize(value);
    if (next) {
        selectTextSize(next);
    }
}

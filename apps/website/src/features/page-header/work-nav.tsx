import { InlineSelect } from '@heroui-pro/react/inline-select';
import { Label, ListBox } from '@heroui/react';
import { ArrowDown01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';

export function WorkScope<Id extends string>({
    items,
    label,
    selected,
    onChange,
}: {
    items: readonly { id: Id; label: string }[];
    label: string;
    selected: Id;
    onChange: (id: Id) => void;
}) {
    return (
        <InlineSelect
            aria-label={label}
            value={selected}
            onChange={(key) => {
                const next = items.find((item) => item.id === key);
                if (next) {
                    onChange(next.id);
                }
            }}
        >
            <InlineSelect.Trigger>
                <InlineSelect.Value />
                <InlineSelect.Indicator>
                    <Icon aria-hidden="true" icon={ArrowDown01Icon} size={14} />
                </InlineSelect.Indicator>
            </InlineSelect.Trigger>
            <InlineSelect.Popover placement="bottom end">
                <ListBox>
                    {items.map((item) => (
                        <ListBox.Item key={item.id} id={item.id} textValue={item.label}>
                            <Label>{item.label}</Label>
                            <ListBox.ItemIndicator />
                        </ListBox.Item>
                    ))}
                </ListBox>
            </InlineSelect.Popover>
        </InlineSelect>
    );
}

import type { TriggerKind } from '@haus/api';
import { Description, Label, ListBox, Select } from '@heroui/react';
import type { TriggerKindOption } from './agent-trigger-model.ts';

export function TriggerKindPicker({
    disabledReasons,
    isDisabled,
    kinds,
    onChange,
    value,
}: {
    disabledReasons: Partial<Record<TriggerKind, string>>;
    isDisabled: boolean;
    kinds: readonly TriggerKindOption[];
    onChange: (kind: TriggerKind) => void;
    value: TriggerKind | null;
}) {
    return (
        <Select
            disabledKeys={kinds
                .filter((option) => disabledReasons[option.kind])
                .map((option) => option.kind)}
            fullWidth
            isDisabled={isDisabled}
            isRequired
            onChange={(selected) => {
                const option = kinds.find((candidate) => candidate.kind === String(selected));
                if (option) {
                    onChange(option.kind);
                }
            }}
            placeholder="Choose a trigger type"
            value={value}
            variant="secondary"
        >
            <Label>Trigger type</Label>
            <Select.Trigger>
                <Select.Value />
                <Select.Indicator />
            </Select.Trigger>
            <Select.Popover>
                <ListBox>
                    {kinds.map((option) => (
                        <ListBox.Item id={option.kind} key={option.kind} textValue={option.label}>
                            <Label>{option.label}</Label>
                            <Description>
                                {disabledReasons[option.kind] ?? option.description}
                            </Description>
                            <ListBox.ItemIndicator />
                        </ListBox.Item>
                    ))}
                </ListBox>
            </Select.Popover>
        </Select>
    );
}

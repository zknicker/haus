import { ItemCard } from '@heroui-pro/react';
import { Description, Label, ListBox, Select } from '@heroui/react';
import {
    parseTaskDelivery,
    setTaskDelivery,
    taskDeliveryOptions,
    useTaskDelivery,
} from '../../../hooks/tasks/task-delivery-preference.ts';

export function TaskDeliveryRow() {
    const delivery = useTaskDelivery();
    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Title>Task messages</ItemCard.Title>
                <ItemCard.Description className="whitespace-normal">
                    What a new message does while a Task works.
                </ItemCard.Description>
            </ItemCard.Content>
            <ItemCard.Action>
                <Select
                    aria-label="Task messages"
                    onChange={applyTaskDelivery}
                    value={delivery}
                    variant="secondary"
                >
                    <Select.Trigger>
                        <Select.Value />
                        <Select.Indicator />
                    </Select.Trigger>
                    <Select.Popover>
                        <ListBox>
                            {taskDeliveryOptions.map((option) => (
                                <ListBox.Item
                                    id={option.id}
                                    key={option.id}
                                    textValue={option.label}
                                >
                                    <div className="flex flex-col">
                                        <Label>{option.label}</Label>
                                        <Description>{option.description}</Description>
                                    </div>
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

export function applyTaskDelivery(value: unknown) {
    const next = parseTaskDelivery(value);
    if (next) {
        setTaskDelivery(next);
    }
}

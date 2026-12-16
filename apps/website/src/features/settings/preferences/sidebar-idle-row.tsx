import { ItemCard } from '@heroui-pro/react';
import { ListBox, Select } from '@heroui/react';
import { idleOptions, setIdleDays, useIdleDays } from '../../../hooks/tasks/sidebar-idle.ts';

export function SidebarIdleRow() {
    const days = useIdleDays();
    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Title>Hide idle tasks in the sidebar</ItemCard.Title>
                <ItemCard.Description className="whitespace-normal">
                    Use “Find tasks” in the command menu to see hidden tasks. Unread messages, open
                    pull requests and decisions for you keep them visible.
                </ItemCard.Description>
            </ItemCard.Content>
            <ItemCard.Action>
                <Select
                    aria-label="Hide idle tasks in the sidebar"
                    onChange={setIdleDays}
                    value={days}
                    variant="secondary"
                >
                    <Select.Trigger>
                        <Select.Value />
                        <Select.Indicator />
                    </Select.Trigger>
                    <Select.Popover>
                        <ListBox>
                            {idleOptions.map((value) => (
                                <ListBox.Item id={value} key={value}>
                                    {value === 'off'
                                        ? 'Never'
                                        : value === '1'
                                          ? 'After 1 day'
                                          : 'After ' + value + ' days'}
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

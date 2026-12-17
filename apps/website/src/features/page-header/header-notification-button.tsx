import { Button, Tooltip } from '@heroui/react';
import { Notification01Icon, NotificationOff01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';

export function HeaderNotificationButton({
    active,
    isPending,
    label,
    onPress,
}: {
    active: boolean;
    isPending: boolean;
    label: string;
    onPress: () => void;
}) {
    return (
        <Tooltip>
            <Button
                aria-label={label}
                aria-pressed={active}
                isIconOnly
                isPending={isPending}
                onPress={onPress}
                size="sm"
                variant="ghost"
            >
                <Icon
                    aria-hidden="true"
                    icon={active ? Notification01Icon : NotificationOff01Icon}
                    size={18}
                />
            </Button>
            <Tooltip.Content>{label}</Tooltip.Content>
        </Tooltip>
    );
}

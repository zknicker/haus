import { ContextMenu } from '@heroui-pro/react';
import { Dropdown, Label } from '@heroui/react';
import { Attachment01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../../components/ui/icon.tsx';

export function ChatSurfaceItems({ isDisabled = false }: { isDisabled?: boolean }) {
    return (
        <Dropdown.Item id="files" isDisabled={isDisabled} textValue="Attachments">
            <Icon icon={Attachment01Icon} size={16} />
            <Label>Attachments</Label>
        </Dropdown.Item>
    );
}

export function ChatContextSurfaceItems({ isDisabled = false }: { isDisabled?: boolean }) {
    return (
        <ContextMenu.Item id="files" isDisabled={isDisabled} textValue="Attachments">
            <Icon icon={Attachment01Icon} size={16} />
            <Label>Attachments</Label>
        </ContextMenu.Item>
    );
}

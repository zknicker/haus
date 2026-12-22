import { Button, Modal, toast } from '@heroui/react';
import { Copy01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { useState } from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { writeClipboardText } from '../../lib/clipboard.ts';
import type { ComputerUsePermission } from './computer-use-model.ts';

export function ComputerUseSetupDialog({
    appPath,
    deviceName,
    onClose,
    onSettings,
    online,
    permission,
    wrongMac,
}: {
    appPath: string;
    deviceName: string;
    onClose: () => void;
    onSettings: (() => void) | undefined;
    online: boolean;
    permission: ComputerUsePermission;
    wrongMac: string | null;
}) {
    const [copied, setCopied] = useState(false);
    const override = permission.pane === 'System & App Protection Override';
    const instruction = copied
        ? 'Press ⌘⇧G in the file picker, paste and press Return.'
        : override
          ? 'Click + → Override System Protections → Choose Apps.'
          : permission.steps;
    return (
        <Modal.Backdrop
            isDismissable
            isOpen
            onOpenChange={(open) => {
                if (!open) {
                    onClose();
                }
            }}
        >
            <Modal.Container size="sm">
                <Modal.Dialog>
                    <Modal.Header>
                        <Modal.Heading>
                            {permission.id === 'accessibility'
                                ? 'Allow screen control'
                                : 'Allow screen recording'}
                        </Modal.Heading>
                        {onSettings ? null : (
                            <p>
                                {wrongMac ??
                                    'Open System Settings on ' +
                                        deviceName +
                                        '. You can use Screen Sharing from another Mac.'}
                            </p>
                        )}
                    </Modal.Header>
                    <Modal.Body>
                        <div className="grid gap-2">
                            <p>
                                Privacy &amp; Security → <strong>{permission.pane}</strong>
                            </p>
                            <p aria-live="polite">
                                {instruction}
                                {copied && override
                                    ? ' Choose Control Your Entire Mac and All Apps.'
                                    : null}
                            </p>
                            {online ? null : (
                                <p role="status">Waiting for {deviceName} to reconnect</p>
                            )}
                        </div>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button slot="close" variant="ghost">
                            Close
                        </Button>
                        <Button
                            onPress={async () => setCopied(await copyPath(appPath))}
                            variant={onSettings ? 'secondary' : 'primary'}
                        >
                            <Icon icon={Copy01Icon} size={16} />
                            {copied ? 'Copied' : 'Copy path'}
                        </Button>
                        {onSettings ? <Button onPress={onSettings}>Open Settings</Button> : null}
                    </Modal.Footer>
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}

async function copyPath(path: string) {
    try {
        await writeClipboardText(path);
        return true;
    } catch {
        toast.danger('Could not copy the path', { description: path });
        return false;
    }
}

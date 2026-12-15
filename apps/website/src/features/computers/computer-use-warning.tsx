import type { ComputerUseReadiness } from '@haus/api';
import { Alert, Button } from '@heroui/react';
import type { ComputerUsePermission } from './computer-use-model.ts';

export function ComputerUseWarning({
    readiness,
    online,
    permission,
    local,
    onSetup,
}: {
    readiness: ComputerUseReadiness | undefined;
    online: boolean;
    permission: ComputerUsePermission | undefined;
    local: boolean;
    onSetup: (id: ComputerUsePermission['id']) => void;
}) {
    if (!online) {
        return (
            <p className="text-muted text-sm">Permissions will update when this Mac reconnects.</p>
        );
    }
    if (!readiness) {
        return <p className="text-muted text-sm">Waiting for this Mac to report permissions.</p>;
    }
    if (!readiness.installed) {
        return (
            <Alert status="warning">
                <Alert.Indicator />
                <Alert.Content>
                    <Alert.Title>Update Haus Computer on this Mac.</Alert.Title>
                </Alert.Content>
            </Alert>
        );
    }
    if (!permission) {
        return null;
    }
    const denied = permission.state === 'denied';
    return (
        <>
            {readiness.permissionsMoved ? (
                <p className="text-muted text-sm">
                    Haus Computer is an app now, so macOS asks again.
                </p>
            ) : null}
            <Alert status={denied ? 'warning' : 'default'}>
                <Alert.Indicator />
                <Alert.Content>
                    <Alert.Title>
                        {denied
                            ? permission.id === 'accessibility'
                                ? 'Allow Haus Computer to control this Mac.'
                                : 'Allow Haus Computer to record the screen.'
                            : 'Couldn’t check ' + permission.pane + '.'}
                    </Alert.Title>
                </Alert.Content>
                <Button onPress={() => onSetup(permission.id)} size="sm" variant="ghost">
                    {local ? 'Open Settings' : 'View steps'}
                </Button>
            </Alert>
        </>
    );
}

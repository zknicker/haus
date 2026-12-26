import type { ModelSignIn } from '@haus/api';
import {
    Button,
    FieldError,
    Form,
    Input,
    Label,
    Link,
    Modal,
    TextField,
    toast,
} from '@heroui/react';
import * as React from 'react';
import { useSubmitModelSignInCode } from '../../../../hooks/servers/use-model-sign-in.ts';
import { openSystemBrowserLink } from '../../../../lib/open-external-link.ts';
import { connectionErrorMessage } from './model-connection-model.ts';

const FORM_ID = 'google-code-form';

export function GoogleCodeStep({
    busy,
    cancelling,
    onCancel,
    serverId,
    signIn,
}: {
    busy: boolean;
    cancelling: boolean;
    onCancel: () => void;
    serverId: string;
    signIn: Extract<ModelSignIn, { state: 'link' }>;
}) {
    const [code, setCode] = React.useState('');
    const submit = useSubmitModelSignInCode();
    const { host } = new URL(signIn.link);

    return (
        <>
            <Modal.Body className="flex flex-col gap-4">
                <p className="text-sm">
                    Sign in at{' '}
                    <Link
                        onPress={() => {
                            openSystemBrowserLink(signIn.link).catch(() =>
                                toast.danger(`Could not open ${host}`)
                            );
                        }}
                    >
                        {host}
                        <Link.Icon />
                    </Link>{' '}
                    and paste the code it shows.
                </p>
                <Form
                    id={FORM_ID}
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (code.trim() && !busy && !submit.isPending) {
                            submit.mutate({ code, serverId, signInId: signIn.signInId });
                        }
                    }}
                >
                    <TextField
                        autoFocus
                        fullWidth
                        isInvalid={submit.isError}
                        onChange={(value) => {
                            setCode(value);
                            submit.reset();
                        }}
                        value={code}
                        variant="secondary"
                    >
                        <Label>Code</Label>
                        <Input autoComplete="off" spellCheck="false" />
                        <FieldError>
                            {submit.isError ? connectionErrorMessage(submit.error) : null}
                        </FieldError>
                    </TextField>
                </Form>
            </Modal.Body>
            <Modal.Footer>
                <Button
                    isDisabled={busy}
                    isPending={cancelling}
                    onPress={onCancel}
                    variant="secondary"
                >
                    Cancel
                </Button>
                <Button
                    form={FORM_ID}
                    isDisabled={busy || code.trim().length === 0}
                    isPending={submit.isPending}
                    type="submit"
                >
                    Connect
                </Button>
            </Modal.Footer>
        </>
    );
}

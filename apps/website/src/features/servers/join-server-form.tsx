import { Input, Label, TextField } from '@heroui/react';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { parseInvitationToken } from './server-choice.ts';
import { invitationRoute } from './server-routes.ts';

export interface JoinServerFormState {
    invitation: string;
    isSubmittable: boolean;
    setInvitation: (invitation: string) => void;
    submit: () => void;
}

export function useJoinServerForm() {
    const navigate = useNavigate();
    const [invitation, setInvitation] = React.useState('');
    const token = parseInvitationToken(invitation);

    return {
        invitation,
        isSubmittable: Boolean(token),
        setInvitation,
        submit: () => {
            if (token) {
                navigate(invitationRoute(token));
            }
        },
    } satisfies JoinServerFormState;
}

export function JoinServerFields({ form }: { form: JoinServerFormState }) {
    return (
        <TextField
            fullWidth
            onChange={form.setInvitation}
            value={form.invitation}
            variant="secondary"
        >
            <Label htmlFor="server-invitation">Invitation</Label>
            <Input
                autoComplete="off"
                id="server-invitation"
                placeholder="https://app.haus.com/invite/…"
            />
        </TextField>
    );
}

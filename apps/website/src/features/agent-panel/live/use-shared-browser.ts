import * as React from 'react';
import { getDesktopBridge } from '../../../lib/desktop-bridge.ts';
import { hausTrpc } from '../../../lib/haus-server.tsx';

interface Reply {
    browserId: string;
    invocationId: string;
    text: string;
    outcome: 'completed' | 'failed' | 'cancelled';
}

export function useSharedBrowser(
    subject: { agentId: string; serverId: string },
    opened: boolean,
    reveal: () => void
) {
    const browser = getDesktopBridge()?.agentBrowser;
    const [id, setId] = React.useState('');
    const [error, setError] = React.useState('');
    const [control, setControl] = React.useState(false);
    const [working, setWorking] = React.useState(false);
    const session = React.useRef('');
    const paused = React.useRef(false);
    const pending = React.useRef<string | null>(null);
    const active = React.useRef<string | null>(null);
    const { mutateAsync } = hausTrpc.browser.answerBrowser.useMutation();

    const stop = React.useCallback(() => {
        const current = session.current;
        session.current = '';
        pending.current = null;
        active.current = null;
        paused.current = false;
        if (current) {
            void browser?.({ kind: 'stop', id: current }).catch(() => undefined);
        }
    }, [browser]);
    React.useEffect(() => stop, [stop]);
    function fail() {
        stop();
        setError('The Haus browser disconnected.');
    }
    async function reply(answer: Reply) {
        if (answer.browserId !== session.current) {
            return;
        }
        try {
            if (!(await mutateAsync(answer)) && session.current === answer.browserId) {
                fail();
            }
        } catch {
            if (session.current === answer.browserId) {
                fail();
            }
        }
    }
    function take() {
        paused.current = true;
        setControl(true);
    }
    function giveBack() {
        paused.current = false;
        setControl(false);
        const invocationId = pending.current;
        pending.current = null;
        if (invocationId) {
            void reply({
                browserId: session.current,
                invocationId,
                outcome: 'completed',
                text: 'The person gave control back. Check the page before continuing.',
            });
        }
    }
    async function run(invocationId: string, args: string[]) {
        const browserId = session.current;
        if (!browserId || !browser) {
            return;
        }
        const key = { browserId, invocationId };
        if (active.current || pending.current) {
            await reply({ ...key, outcome: 'failed', text: 'The shared browser is busy.' });
            return;
        }
        if (args[0] === 'handoff') {
            pending.current = invocationId;
            take();
            return;
        }
        if (paused.current) {
            await reply({
                ...key,
                outcome: 'failed',
                text: 'The person has control of the Haus browser.',
            });
            return;
        }
        active.current = invocationId;
        setWorking(true);
        let result: Reply;
        try {
            const text = await browser({ id: browserId, kind: 'run', args });
            if (text === undefined) {
                throw new Error('No browser result.');
            }
            result = { ...key, outcome: 'completed', text };
        } catch (cause) {
            result = {
                ...key,
                outcome: 'failed',
                text:
                    cause instanceof Error
                        ? cause.message.slice(0, 1000)
                        : 'The browser command failed.',
            };
        }
        if (session.current === browserId && active.current === invocationId) {
            active.current = null;
            setWorking(false);
            await reply(result);
        }
    }

    const { reset } = hausTrpc.browser.hostBrowser.useSubscription(subject, {
        enabled: !error && Boolean(browser),
        onComplete: () => {
            if (session.current) {
                fail();
            }
        },
        onError: fail,
        onData(event) {
            if (event.kind === 'ready') {
                if (!browser) {
                    fail();
                    return;
                }
                stop();
                setControl(false);
                setWorking(false);
                const browserId = event.browserId;
                session.current = browserId;
                void browser({
                    kind: 'start',
                    id: browserId,
                    profile: event.profile,
                    domains: event.domains,
                }).then(() => {
                    if (browserId === session.current) {
                        setId(browserId);
                    }
                }, fail);
            } else if (event.kind === 'cancel') {
                if (pending.current === event.invocationId) {
                    pending.current = null;
                    void reply({
                        browserId: session.current,
                        invocationId: event.invocationId,
                        outcome: 'cancelled',
                        text: '',
                    });
                } else if (active.current === event.invocationId) {
                    fail();
                }
            } else {
                reveal();
                void run(event.invocationId, event.args);
            }
        },
    });
    const wasOpen = React.useRef(opened);
    React.useEffect(() => {
        const closing = wasOpen.current && !opened;
        wasOpen.current = opened;
        if (closing && !error) {
            stop();
            reset();
        }
    }, [opened, error, reset, stop]);

    async function clear() {
        if (!session.current || !browser) {
            throw new Error('The browser is disconnected.');
        }
        const current = session.current;
        await browser({ kind: 'clear', id: current });
        if (session.current === current) {
            stop();
            setId('');
            reset();
        }
    }
    function dismissPopup() {
        if (session.current) {
            void browser?.({ kind: 'dismiss-popup', id: session.current }).catch(fail);
        }
    }
    return {
        clear: id && !error && !working && !control ? clear : undefined,
        retry: () => setError(''),
        control,
        dismissPopup,
        error,
        giveBack,
        id,
        take,
        working,
    };
}

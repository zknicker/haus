import { Button, Disclosure } from '@heroui/react';
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import {
    revealLoadedMessage,
    type ScrollToMessage,
    useChatMessageNavigation,
} from './use-chat-message-navigation.ts';

const target = { id: 'm1', sequence: 1 };
const foldedTarget = { id: 'm2', sequence: 2 };

function NavigationFixture() {
    const transcript = React.useRef<HTMLDivElement | null>(null);
    const [jump, setJump] = React.useState('');
    const [directResult, setResult] = React.useState('');
    const scroller = React.useRef<ScrollToMessage>((id) => {
        setJump(id);
        return true;
    });
    const { revealMessage } = useChatMessageNavigation({
        chatId: 'chat_one',
        fetchOlderHistory: () => Promise.reject(new Error('Unexpected history request')),
        hasOlderHistory: false,
        messages: [target, foldedTarget],
        scroller,
        transcript,
    });

    return (
        <>
            <button
                type="button"
                onClick={() => {
                    const found = revealLoadedMessage(transcript, target);
                    const missing = revealLoadedMessage({ current: null }, target);
                    setResult(`${found}:${missing}`);
                }}
            >
                Reveal loaded message
            </button>
            <button type="button" onClick={() => revealMessage(target)}>
                Jump to message
            </button>
            <button type="button" onClick={() => revealMessage(foldedTarget)}>
                Jump to folded message
            </button>
            <div data-message-id="m1" id="duplicate">
                Other transcript
            </div>
            <div ref={transcript}>
                <div data-message-id="turn:m1" data-slot="message-scroller-item">
                    <div data-message-id="m1" id="message">
                        Transcript message
                    </div>
                </div>
                <Disclosure>
                    <Disclosure.Heading>
                        <Button slot="trigger">Folded row</Button>
                    </Disclosure.Heading>
                    <Disclosure.Content>
                        <div data-message-id="m2" id="folded">
                            Folded message
                        </div>
                    </Disclosure.Content>
                </Disclosure>
            </div>
            <output id="result">{directResult}</output>
            <output id="jump">{jump}</output>
        </>
    );
}

const mount = document.querySelector('#root');
if (mount) {
    createRoot(mount).render(<NavigationFixture />);
}

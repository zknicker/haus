import { readChatScrollPosition } from './chat-scroll-position-memory.tsx';

declare global {
    interface Window {
        readFixtureScrollPosition: typeof readChatScrollPosition;
    }
}

window.readFixtureScrollPosition = readChatScrollPosition;

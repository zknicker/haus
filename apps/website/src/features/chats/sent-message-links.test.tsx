import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { SentMessageLinks } from './sent-message-links.tsx';

test('each chat gets one link, to the first post there', () => {
    const markup = renderToStaticMarkup(
        <MemoryRouter initialEntries={['/s/haus/chats/cht_forge']}>
            <Routes>
                <Route
                    element={
                        <SentMessageLinks
                            posts={[
                                { channelName: 'q4-prep', chatId: 'cht_q4', messageId: 'msg_1' },
                                { channelName: 'ops', chatId: 'cht_ops', messageId: 'msg_2' },
                                { channelName: 'q4-prep', chatId: 'cht_q4', messageId: 'msg_3' },
                                {
                                    captain: {
                                        agentId: 'agt_rally',
                                        content: 'Is the trim done?',
                                        createdAt: '2026-12-28T12:00:00.000Z',
                                    },
                                    channelName: 'Rally',
                                    chatId: 'cht_rally',
                                    messageId: 'msg_4',
                                },
                            ]}
                        />
                    }
                    path="/s/:slug/*"
                />
            </Routes>
        </MemoryRouter>
    );
    expect(markup.match(/href="[^"]+"/gu)).toEqual([
        'href="/s/haus/chats/cht_q4?message=msg_1"',
        'href="/s/haus/chats/cht_ops?message=msg_2"',
        'href="/s/haus/chats/cht_rally?message=msg_4"',
    ]);
    expect(markup).toContain('#q4-prep');
    expect(markup).toContain('>Rally<');
});

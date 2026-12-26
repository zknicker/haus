import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ChannelPostLinks } from './channel-post-links.tsx';

test('each channel gets one link, to the first post there', () => {
    const markup = renderToStaticMarkup(
        <MemoryRouter initialEntries={['/s/haus/chats/cht_forge']}>
            <Routes>
                <Route
                    element={
                        <ChannelPostLinks
                            posts={[
                                { channelName: 'q4-prep', chatId: 'cht_q4', messageId: 'msg_1' },
                                { channelName: 'ops', chatId: 'cht_ops', messageId: 'msg_2' },
                                { channelName: 'q4-prep', chatId: 'cht_q4', messageId: 'msg_3' },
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
    ]);
    expect(markup).toContain('#q4-prep');
});

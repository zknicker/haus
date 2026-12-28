import { cleanups } from '../runner-test-server.ts';
import { chatGptToken } from './codex-connections.fixture.ts';

type AuthBody = Readonly<Record<string, string>>;
export type AuthAnswer = (body: AuthBody) => Promise<Response> | Response;

const authPaths = {
    poll: '/api/accounts/deviceauth/token',
    token: '/oauth/token',
    userCode: '/api/accounts/deviceauth/usercode',
} as const;

export function chatGptAuthStandIn(
    answers: Partial<Record<keyof typeof authPaths, AuthAnswer | readonly AuthAnswer[]>>
) {
    const requests: { body: AuthBody; path: string }[] = [];
    const server = Bun.serve({
        async fetch(request) {
            const { pathname } = new URL(request.url);
            const body = await bodyOf(request);
            const earlier = requests.filter(({ path }) => path === pathname).length;
            requests.push({ body, path: pathname });
            const route = Object.entries(answers).find(
                ([name]) => authPaths[name as keyof typeof authPaths] === pathname
            )?.[1];
            const answer = typeof route === 'function' ? route : route?.[earlier];
            return answer ? await answer(body) : new Response('no answer', { status: 500 });
        },
        hostname: '127.0.0.1',
        port: 0,
    });
    cleanups.push(() => server.stop(true));
    return {
        requests,
        sent: (name: keyof typeof authPaths) =>
            requests.filter(({ path }) => path === authPaths[name]).map(({ body }) => body),
        url: `http://127.0.0.1:${server.port}`,
    };
}

export function issues(name: string, seconds = 3600) {
    return () =>
        Response.json({
            access_token: chatGptToken(name),
            expires_in: seconds,
            id_token: 'id-token',
            refresh_token: `refresh-${name}`,
        });
}

async function bodyOf(request: Request) {
    const text = await request.text();
    const body: AuthBody = request.headers.get('content-type')?.includes('json')
        ? JSON.parse(text)
        : Object.fromEntries(new URLSearchParams(text));
    return body;
}

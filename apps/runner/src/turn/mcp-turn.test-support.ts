import { chatGptConnection } from '../codex/codex-connections.fixture.ts';
import { calls, says } from '../codex/codex-stand-in.ts';
import { connectedRunner } from '../model-connections/connection-test-host.ts';
import type { StandInRoutes } from '../runner-test-server.ts';

export const mcpSearchCode =
    'return (await tools.search({ query: "private-search-query" })).total;';

export async function mcpSearchingRunner(routes: StandInRoutes, turns: number) {
    let answered = 0;
    const runner = await connectedRunner(
        () => {
            answered += 1;
            if (answered > turns * 2) {
                return new Response(null, { status: 500 });
            }
            return answered % 2 === 1
                ? calls(`call_${(answered + 1) / 2}`, 'execute', { code: mcpSearchCode })
                : says(`msg_${answered / 2}`, 'private-model-reply');
        },
        { usageRoutes: routes }
    );
    runner.server.send({
        connections: [chatGptConnection('first')],
        type: 'runner-model-connections',
    });
    return runner;
}

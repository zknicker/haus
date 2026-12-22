import type { InferQueryLikeData } from '@trpc/react-query/shared';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { changeItem, shown } from '../../lib/instant-write.ts';

type Computer = InferQueryLikeData<typeof hausTrpc.computer.list>[number];

export function computerShown(
    serverId: string,
    computerId: string,
    change: (computer: Computer) => Computer
) {
    return shown(hausTrpc.computer.list, { serverId }, (computers) =>
        changeItem(computers, (computer) => computer.id === computerId, change)
    );
}

import {
    parseRealtimeMark,
    type RealtimeMark,
    realtimeMarkHeader,
} from '@haus/api/realtime-changes';
import type { TRPCLink } from '@trpc/client';
import { tap } from '@trpc/server/observable';
import type { HausRouter } from '../../../server/src/haus-api/router.ts';

export type HearAnswer = (answer: unknown, heard: RealtimeMark) => void;

export function realtimeMarkLink(hear: HearAnswer) {
    const link: TRPCLink<HausRouter> =
        () =>
        ({ next, op }) =>
            next(op).pipe(
                tap({
                    next: ({ context, result }) => {
                        const heard = markOf(context?.response);
                        if (heard && 'data' in result) {
                            hear(result.data, heard);
                        }
                    },
                })
            );
    return link;
}

function markOf(response: unknown) {
    return response instanceof Response
        ? parseRealtimeMark(response.headers.get(realtimeMarkHeader))
        : null;
}

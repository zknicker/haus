import { notifyManager, useMutation, useQueryClient } from '@tanstack/react-query';
import { TRPCClientError } from '@trpc/client';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { useUploadServerAttachment } from '../../hooks/servers/use-upload-server-attachment.ts';
import { preloadTaskReads } from '../../hooks/tasks/use-preload-task.ts';
import { useStartTask } from '../../hooks/tasks/use-start-task.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { settledWithin } from '../../lib/settled-within.ts';
import { serverRouteModules } from '../../routes/app/server-route-modules.ts';
import { taskRoute } from '../servers/server-routes.ts';
import { settleHomeDraft } from './home-draft.ts';
import { homeRequestId } from './home-request-id.ts';
import { type HomeAsk, homeSendErrorMessage, isHomeRefusal, planHomeTask } from './home-send.ts';
import { markHomeUploadsTaken, uploadHomeAttachment } from './home-uploads.ts';

const preloadMaxMs = 800;

export function useHomeSend({ draftKey, slug }: { draftKey: string; slug: string }) {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const utils = hausTrpc.useUtils();
    const start = useStartTask();
    const upload = useUploadServerAttachment();
    const mutationKey = ['home-send', draftKey];
    const { mutate } = useMutation({
        mutationFn: async (ask: HomeAsk) => {
            const { projectChatId: chatId, serverId } = ask;
            const attachmentIds = await Promise.all(
                ask.attachments.map((attachment) =>
                    uploadHomeAttachment(ask, attachment, (file) =>
                        upload.mutateAsync({ ...file, chatId, serverId })
                    )
                )
            );
            try {
                serverRouteModules.task.preload();
                const started = await start.mutateAsync(planHomeTask(ask, attachmentIds));
                await settledWithin(
                    preloadTaskReads({ queryClient, serverId, task: started.task, utils }),
                    preloadMaxMs
                );
                return started;
            } catch (error) {
                if (!(error instanceof TRPCClientError && isHomeRefusal(error))) {
                    markHomeUploadsTaken(ask);
                }
                throw error;
            }
        },
        mutationKey,
        onSuccess: (_started, ask) => settleHomeDraft(draftKey, ask),
    });
    const latest = useLatestHomeSend(mutationKey);
    return {
        error: latest?.error ? homeSendErrorMessage(latest.error) : null,
        isPending: latest?.status === 'pending',
        send: (ask: Omit<HomeAsk, 'requestId'>) => {
            if (queryClient.isMutating({ mutationKey }) > 0) {
                return;
            }
            mutate(
                { ...ask, requestId: homeRequestId(draftKey, ask) },
                { onSuccess: ({ task }) => navigate(taskRoute(slug, task.shortId)) }
            );
        },
    };
}

function useLatestHomeSend(mutationKey: readonly string[]) {
    const mutations = useQueryClient().getMutationCache();
    const subscribe = React.useCallback(
        (listener: () => void) => mutations.subscribe(notifyManager.batchCalls(listener)),
        [mutations]
    );
    const read = () => mutations.findAll({ mutationKey }).at(-1)?.state;
    return React.useSyncExternalStore(subscribe, read, read);
}

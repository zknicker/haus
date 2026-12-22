import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useUploadServerAttachment } from '../../hooks/servers/use-upload-server-attachment.ts';
import { useStartTask } from '../../hooks/tasks/use-start-task.ts';
import { taskRoute } from '../servers/server-routes.ts';
import { settleHomeDraft, uploadHomeAttachment } from './home-draft.ts';
import { type HomeAsk, homeSendErrorMessage, planHomeTask } from './home-send.ts';

export function useHomeSend({ draftKey, slug }: { draftKey: string; slug: string }) {
    const navigate = useNavigate();
    const start = useStartTask();
    const upload = useUploadServerAttachment();
    const send = useMutation({
        mutationFn: async (ask: HomeAsk) => {
            const { projectChatId, serverId } = ask;
            const attachmentIds = await Promise.all(
                ask.attachments.map((attachment) =>
                    uploadHomeAttachment(projectChatId, attachment, (file) =>
                        upload.mutateAsync({ ...file, chatId: projectChatId, serverId })
                    )
                )
            );
            return await start.mutateAsync(planHomeTask(ask, attachmentIds));
        },
        onSuccess: (_started, ask) => settleHomeDraft(draftKey, ask),
    });
    return {
        error: send.error ? homeSendErrorMessage(send.error) : null,
        isPending: send.isPending,
        send: (ask: HomeAsk) =>
            send.mutate(ask, {
                onSuccess: ({ task }) => navigate(taskRoute(slug, task.shortId)),
            }),
    };
}

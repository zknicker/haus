import {
    agentFenceCommandSchema,
    type DevServerStopRequest,
    devServerStopRequestSchema,
    type InvokeCancelCommand,
    type InvokeCommand,
    invokeCancelCommandSchema,
    invokeCommandSchema,
    invokeResultAckSchema,
    processExitAckSchema,
    type SessionArchiveCommand,
    sessionArchiveCommandSchema,
} from '@haus/api';
import type * as z from 'zod';

export function createFrameReceiver(handle: {
    acknowledge: (invocationId: string) => void;
    acknowledgeExit: (processId: string) => void;
    archive: (command: SessionArchiveCommand) => void;
    cancel: (command: InvokeCancelCommand) => void;
    fence: (agentId: string) => void;
    invoke: (command: InvokeCommand) => void;
    stopDevServer: (request: DevServerStopRequest) => void;
}) {
    return (frame: unknown) => {
        if (!isRecord(frame)) {
            return false;
        }
        switch (frame.type) {
            case 'invoke':
                withParsed(invokeCommandSchema, frame, handle.invoke);
                return true;
            case 'invoke-cancel':
                withParsed(invokeCancelCommandSchema, frame, handle.cancel);
                return true;
            case 'agent-fence':
                withParsed(agentFenceCommandSchema, frame, ({ agentId }) => handle.fence(agentId));
                return true;
            case 'task-archive':
                withParsed(sessionArchiveCommandSchema, frame, handle.archive);
                return true;
            case 'dev-server-stop':
                withParsed(devServerStopRequestSchema, frame, handle.stopDevServer);
                return true;
            case 'invoke-result-ack':
                withParsed(invokeResultAckSchema, frame, ({ invocationId }) =>
                    handle.acknowledge(invocationId)
                );
                return true;
            case 'process-exit-ack':
                withParsed(processExitAckSchema, frame, ({ processId }) =>
                    handle.acknowledgeExit(processId)
                );
                return true;
            default:
                return false;
        }
    };
}

function withParsed<Command>(
    schema: z.ZodType<Command>,
    frame: Record<string, unknown>,
    handle: (command: Command) => void
) {
    const parsed = schema.safeParse(frame);
    if (parsed.success) {
        handle(parsed.data);
    } else {
        console.error(`Ignored a malformed ${String(frame.type)} frame.`, parsed.error.message);
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

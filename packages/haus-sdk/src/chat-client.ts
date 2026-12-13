import type {
    components,
    HausArtifact,
    HausChat,
    HausChatMessageReceipt,
    HausChatResponse,
    HausChatTimelinePage,
    HausClearChatReceipt,
    HausCreateChatRequest,
    HausCreateDeliveryRequest,
    HausCreateMessageRequest,
    HausDeleteResponseReceipt,
    HausListChatsResponse,
    HausListMessagesResponse,
    HausListResponsesResponse,
    HausMarkReadRequest,
    HausResponseActivity,
    HausResponseEvidence,
    HausTurnFileChangeEvidence,
    HausTurnPromptEvidence,
    HausUpsertArtifactRequest,
    HausUpsertResponseActivityRequest,
    HausUpsertResponseRequest,
} from '@haus/api';
import type { HausRequester } from './request.ts';

type HausDeliveryReceipt = components['schemas']['DeliveryReceipt'];
type HausReadReceipt = components['schemas']['ReadReceipt'];
export class HausChatClient {
    readonly #client: HausRequester;

    constructor(client: HausRequester) {
        this.#client = client;
    }

    list(input: { cursor?: string | null; limit?: number; readerId?: string } = {}) {
        return this.#client.request<HausListChatsResponse>('/api/chats', {
            query: {
                cursor: input.cursor,
                limit: input.limit,
                reader_id: input.readerId,
            },
        });
    }

    create(input: HausCreateChatRequest) {
        return this.#client.request<HausChat>('/api/chats', {
            body: input,
            method: 'POST',
        });
    }

    get(chatId: string, input: { readerId?: string } = {}) {
        return this.#client.request<HausChat>(`/api/chats/${encodeURIComponent(chatId)}`, {
            query: { reader_id: input.readerId },
        });
    }

    messages(
        chatId: string,
        input: { afterSequence?: number; beforeSequence?: number; limit?: number } = {}
    ) {
        return this.#client.request<HausListMessagesResponse>(
            `/api/chats/${encodeURIComponent(chatId)}/messages`,
            {
                query: {
                    after_sequence: input.afterSequence,
                    before_sequence: input.beforeSequence,
                    limit: input.limit,
                },
            }
        );
    }

    searchMessages(chatId: string, input: { limit?: number; query: string }) {
        return this.#client.request<HausListMessagesResponse>(
            `/api/chats/${encodeURIComponent(chatId)}/messages/search`,
            {
                query: {
                    limit: input.limit,
                    query: input.query,
                },
            }
        );
    }

    timeline(
        chatId: string,
        input: { beforeSequence?: number; limit?: number; readerId?: string } = {}
    ) {
        return this.#client.request<HausChatTimelinePage>(
            `/api/chats/${encodeURIComponent(chatId)}/timeline`,
            {
                query: {
                    before_sequence: input.beforeSequence,
                    limit: input.limit,
                    reader_id: input.readerId,
                },
            }
        );
    }

    responses(chatId: string, input: { afterSequence?: number; limit?: number } = {}) {
        return this.#client.request<HausListResponsesResponse>(
            `/api/chats/${encodeURIComponent(chatId)}/responses`,
            {
                query: {
                    after_sequence: input.afterSequence,
                    limit: input.limit,
                },
            }
        );
    }

    activity(chatId: string, activityId: string) {
        return this.#client.request<HausResponseActivity>(
            `/api/chats/${encodeURIComponent(chatId)}/activity/${encodeURIComponent(activityId)}`
        );
    }

    responseEvidence(chatId: string, responseId: string) {
        return this.#client.request<HausResponseEvidence>(
            `/api/chats/${encodeURIComponent(chatId)}/responses/${encodeURIComponent(responseId)}/evidence`
        );
    }

    turnPrompt(runId: string) {
        return this.#client.request<HausTurnPromptEvidence>(
            `/api/turns/${encodeURIComponent(runId)}/prompt`
        );
    }

    turnFileChanges(runId: string) {
        return this.#client.request<HausTurnFileChangeEvidence>(
            `/api/turns/${encodeURIComponent(runId)}/file-changes`
        );
    }

    createMessage(chatId: string, input: HausCreateMessageRequest) {
        return this.#client.request<HausChatMessageReceipt>(
            `/api/chats/${encodeURIComponent(chatId)}/messages`,
            {
                body: input,
                method: 'POST',
            }
        );
    }

    createDelivery(chatId: string, input: HausCreateDeliveryRequest) {
        return this.#client.request<HausDeliveryReceipt>(
            `/api/chats/${encodeURIComponent(chatId)}/deliveries`,
            {
                body: input,
                method: 'POST',
            }
        );
    }

    upsertResponse(chatId: string, input: HausUpsertResponseRequest) {
        return this.#client.request<HausChatResponse>(
            `/api/chats/${encodeURIComponent(chatId)}/responses`,
            {
                body: input,
                method: 'POST',
            }
        );
    }

    upsertResponseActivity(
        chatId: string,
        responseId: string,
        input: HausUpsertResponseActivityRequest
    ) {
        return this.#client.request<HausResponseActivity>(
            `/api/chats/${encodeURIComponent(chatId)}/responses/${encodeURIComponent(responseId)}/activity`,
            {
                body: input,
                method: 'POST',
            }
        );
    }

    upsertArtifact(chatId: string, input: HausUpsertArtifactRequest) {
        return this.#client.request<HausArtifact>(
            `/api/chats/${encodeURIComponent(chatId)}/artifacts`,
            {
                body: input,
                method: 'POST',
            }
        );
    }

    markRead(chatId: string, input: HausMarkReadRequest) {
        return this.#client.request<HausReadReceipt>(
            `/api/chats/${encodeURIComponent(chatId)}/read`,
            {
                body: input,
                method: 'POST',
            }
        );
    }

    clear(chatId: string) {
        return this.#client.request<HausClearChatReceipt>(
            `/api/chats/${encodeURIComponent(chatId)}/clear`,
            {
                method: 'POST',
            }
        );
    }

    deleteResponse(responseId: string) {
        return this.#client.request<HausDeleteResponseReceipt>(
            `/api/responses/${encodeURIComponent(responseId)}`,
            {
                method: 'DELETE',
            }
        );
    }
}

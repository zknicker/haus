/// The shared Apple clients send a stable nonce for each attempt at the same message.
public struct ChatSendInput: Encodable, Sendable {
    let serverId: String
    let chatId: String
    let content: String
    let nonce: String
    let attachmentIds: [String]
    let replyToMessageId: String?
    /// How a Task chat's message reaches its working agent.
    let delivery: TaskDeliveryMode?

    public init(
        serverId: String, chatId: String, content: String, nonce: String,
        attachmentIds: [String] = [], replyToMessageId: String? = nil, delivery: TaskDeliveryMode? = nil
    ) {
        self.serverId = serverId
        self.chatId = chatId
        self.content = content
        self.nonce = nonce
        self.attachmentIds = attachmentIds
        self.replyToMessageId = replyToMessageId
        self.delivery = delivery
    }
}
